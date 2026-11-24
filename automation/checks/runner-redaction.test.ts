import { expect, test } from 'bun:test';
import type { JSONReport } from '@playwright/test/reporter';
import { redact, redactTestTitle } from '../runner/env';
import { redactPlaywrightReport } from '../runner/run';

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
