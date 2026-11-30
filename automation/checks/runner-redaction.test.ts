import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { JSONReport } from '@playwright/test/reporter';
import { redact, redactTestTitle } from '../runner/env';
import { redactPlaywrightReport } from '../runner/run';
import { buildRunResult, parsePlaywrightReport, saveRunResult } from '../runner/run-result';
import { journalBody } from '../runner/publish-run';
import { readSavedResult } from '../runner/saved-run-result';

test('masks a two-character password in text and Playwright diagnostics', () => {
  const key = 'R7_USER1_PASSWORD';
  const previous = process.env[key];
  const secret = 'SM';
  process.env[key] = secret;
  try {
    expect(redact('Password echoed: SM')).toBe('Password echoed: ***');
    expect(redact('\x1b[31mReceived: hidden\x1b[0m; S\x1b[2mM')).toBe('Received: hidden; ***');
    expect(redactTestTitle('SM-0001 echo SM')).toBe('SM-0001 echo ***');
    const fixture = {
      suites: [{ specs: [{
        title: 'SM-0001 echo SM',
        tests: [{
          projectName: 'chromium',
          status: 'unexpected',
          results: [{
            status: 'failed',
            stderr: [{ text: 'Password echoed: SM' }],
            stdout: [{ buffer: Buffer.from('Password echoed: SM').toString('base64') }],
          }],
        }],
      }] }],
    } as JSONReport;
    const entry = JSON.parse(redactPlaywrightReport(fixture)).suites[0].specs[0];
    expect(entry.title).toBe('SM-0001 echo ***');
    const run = entry.tests[0];
    expect(run.status).toBe('unexpected');
    expect(run.results[0].status).toBe('failed');
    expect(run.results[0].stderr[0].text).toBe('Password echoed: ***');
    expect(Buffer.from(run.results[0].stdout[0].buffer, 'base64').toString()).toBe('Password echoed: ***');
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});

test('a short credential that overlaps status and project names preserves the report structure', () => {
  const key = 'R7_USER1_PASSWORD';
  const previous = process.env[key];
  process.env[key] = 'ed';
  try {
    const report = redactPlaywrightReport({ status: 'failed', projectName: 'msedge', message: 'echo ed' } as unknown as JSONReport);
    expect(JSON.parse(report)).toEqual({ status: 'failed', projectName: 'msedge', message: 'echo ***' });
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});

test('preserves base64 when only its encoded spelling overlaps a credential', () => {
  const prior = process.env.R7_USER1_PASSWORD;
  process.env.R7_USER1_PASSWORD = 'YW';
  try {
    const report = { stdout: [{ buffer: 'YWJj' }] } as unknown as JSONReport;
    expect(JSON.parse(redactPlaywrightReport(report)).stdout[0].buffer).toBe('YWJj');
  } finally {
    if (prior === undefined) delete process.env.R7_USER1_PASSWORD;
    else process.env.R7_USER1_PASSWORD = prior;
  }
});

test('only publishes attachment links created inside the saved report', () => {
  const report = {
    attachments: [
      { name: 'outside', contentType: 'image/png', path: '/outside/SM-0001.png' },
      { name: 'local', contentType: 'image/png', path: '/private/run/SM-0001.png' },
    ],
  } as unknown as JSONReport;
  const masked = JSON.parse(redactPlaywrightReport(report, new Map([['/private/run/SM-0001.png', 'attachments/2-1-1.png']])));
  expect(masked.attachments[0].path).toBeUndefined();
  expect(masked.attachments[1].path).toBe('attachments/2-1-1.png');
});

test('outside-plan filenames that contain a credential disappear from the saved result and reports', async () => {
  const previous = process.env.R7_USER1_PASSWORD;
  const secret = 'fixture_sensitive_filename';
  const runDir = mkdtempSync(join(tmpdir(), 'r7-redact-file-'));
  process.env.R7_USER1_PASSWORD = secret;
  try {
    const report = parsePlaywrightReport(JSON.stringify({ errors: [], suites: [{ specs: [
      { title: 'SM-0999 Additional fixture', file: 'smoke/SM-0999-' + secret + '.spec.ts',
        tests: [{ projectName: 'chrome', expectedStatus: 'passed', annotations: [], results: [{
          workerIndex: 0, retry: 0, status: 'passed', startTime: '2026-11-30T09:00:00.000Z',
          duration: 1, annotations: [], attachments: [], errors: [],
        }] }] },
    ] }] }));
    const { result } = await buildRunResult({
      plan: { setupId: 'SM-0000', setupFile: 'setup/SM-0000-login.setup.ts', setupProjects: ['setup-chrome'],
        expected: [], expectedProductIds: [], browsers: ['chrome'] },
      operationId: crypto.randomUUID(), runDir, startedAt: new Date(), report, finished: true, stand: null,
      signal: null, playwrightExitCode: 0, diagnostics: [], failures: [],
    });
    saveRunResult(runDir, result);
    const saved = readSavedResult(readFileSync(join(runDir, 'result.json')));
    const reports = ['result.json', 'report.md', 'report.html'].map(name => readFileSync(join(runDir, name), 'utf8'));
    for (const body of [...reports, journalBody(result)]) expect(body, 'saved report contains fixture credential').not.toContain(secret);
    expect(saved.result.tests['SM-0999'].chrome).toMatchObject({ file: '', outsidePlan: true, status: 'passed' });
    expect(result.diagnostics.join(' ')).toContain('Фактическая попытка вне плана');
  } finally {
    rmSync(runDir, { recursive: true, force: true });
    if (previous === undefined) delete process.env.R7_USER1_PASSWORD;
    else process.env.R7_USER1_PASSWORD = previous;
  }
});
