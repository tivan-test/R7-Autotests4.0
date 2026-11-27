import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildRunResult, parsePlaywrightReport } from '../runner/run-result';

test('an inline PNG write failure is reported without losing completed verdicts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'r7-inline-'));
  try {
    mkdirSync(join(dir, 'artifacts/final'), { recursive: true });
    writeFileSync(join(dir, 'artifacts/final/inline-png'), 'not a directory');
    const file = 'smoke/SM-0001-chats-section.spec.ts';
    const setupFile = 'setup/SM-0000-login.setup.ts';
    const attempt = { workerIndex: 0, retry: 0, status: 'passed', duration: 1,
      startTime: '2026-11-24T08:00:00.000Z', annotations: [], attachments: [], errors: [] };
    const report = parsePlaywrightReport(JSON.stringify({ errors: [], suites: [{ specs: [
      { file: setupFile, title: 'SM-0000 Fixture', tests: [{ projectName: 'setup', annotations: [], expectedStatus: 'passed', results: [attempt] }] },
      { file, title: 'SM-0001 Fixture', tests: [{ projectName: 'chromium', annotations: [], expectedStatus: 'passed', results: [{ ...attempt,
        attachments: [{ name: 'inline', contentType: 'image/png', body: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jvHkAAAAASUVORK5CYII=' }] }] }] },
    ] }] }));
    const { result } = await buildRunResult({
      plan: { setupId: 'SM-0000', setupFile, expectedProductIds: ['SM-0001'], browsers: ['chromium'], expected: [{ id: 'SM-0001', project: 'chromium', file }] },
      startedAt: new Date(attempt.startTime), runDir: dir, operationId: 'fixture', report, stand: null,
      finished: true, playwrightExitCode: 0, signal: null, diagnostics: [], failures: [],
    });
    expect(result.tests['SM-0000'].setup.status).toBe('passed');
    expect(result.tests['SM-0001'].chromium.status).toBe('passed');
    expect(result.executedProductIds).toEqual(['SM-0001']);
    expect(result.diagnostics).toContainEqual(expect.stringContaining('PNG'));
    expect(result.tests['SM-0001'].chromium.shots).toEqual([]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
