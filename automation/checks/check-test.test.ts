import { expect, test } from 'bun:test';

const file = 'tests/web-pc/smoke/SM-0099-fixture.spec.ts';
const source = `
import { test, expect } from '@playwright/test';
test('SM-0099 Фикстура', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await test.step('1. Открыть окно.', async () => {
    // Ожидание 1: После шага 1 видно окно.
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
`;

function lint(code: string) {
  const result = Bun.spawnSync([process.execPath, '--no-env-file', 'node_modules/eslint/bin/eslint.js', '--stdin', '--stdin-filename', file], {
    cwd: new URL('../..', import.meta.url).pathname,
    stdin: Buffer.from(code),
  });
  return { code: result.exitCode, output: result.stdout.toString() + result.stderr.toString() };
}

test('the author expectation needs an assertion in the corresponding step', () => {
  expect(lint(source).code).toBe(0);
  const missing = lint(source.replace("await expect(page.getByRole('dialog')).toBeVisible();", ''));
  expect(missing.code).toBe(1);
  expect(missing.output).toContain('r7/authored-expectation');
  const missingComment = lint(source.replace('// Ожидание 1: После шага 1 видно окно.', ''));
  expect(missingComment.code).toBe(1);
  expect(missingComment.output).toContain('r7/authored-expectation');
});

test('check rejects wrong kind, duplicate account tags and an arbitrary delay', () => {
  const invalid = lint(source.replace("'@smoke'", "'@regress', '@accounts-2'")
    .replace('await expect', 'await page.waitForTimeout(50); await expect'));
  expect(invalid.code).toBe(1);
  expect(invalid.output).toContain('r7/kind');
  expect(invalid.output).toContain('r7/accounts');
  expect(invalid.output).toContain('playwright/no-wait-for-timeout');
});
