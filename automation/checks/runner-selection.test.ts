import { expect, test } from 'bun:test';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProductCatalog, makeRunPlan } from '../runner/run';
import { selectProductIds } from '../runner/selection';

test('Playwright discovers ten product IDs, with setup as a separate role', async () => {
  const catalog = await loadProductCatalog();
  expect(selectProductIds(catalog, {})).toEqual(Array.from({ length: 10 }, (_, i) => `SM-${String(i + 1).padStart(4, '0')}`));
  expect(selectProductIds(catalog, { grep: /SM-0001 / })).toEqual(['SM-0001']);
  expect(selectProductIds(catalog, { only: 'smoke' })).toHaveLength(10);
  expect(selectProductIds(catalog, { ids: ['SM-0003', 'SM-0001', 'SM-0003'] })).toEqual(['SM-0001', 'SM-0003']);
  expect(selectProductIds(catalog, { ids: ['SM-0000'] })).toEqual([]);
  expect(() => selectProductIds(catalog, { ids: ['SM-0001', 'RG-0999'] })).toThrow('RG-0999');
  expect(() => selectProductIds(catalog, { ids: [''] })).toThrow('--ids');
  expect(() => selectProductIds(catalog, { ids: ['SM-0002'], only: 'regress' })).toThrow('--ids');
  expect(() => selectProductIds(catalog, { only: 'regress' })).toThrow('нет тестов');
  expect(makeRunPlan(catalog, { browsers: ['firefox'], grep: /SM-0001 / })).toMatchObject({
    setupId: 'SM-0000',
    expected: [{ id: 'SM-0001', project: 'firefox' }],
    browsers: ['firefox'],
    additionalAccounts: [],
  });
});

const item = { id: 'SM-0001', title: 'SM-0001 Чаты', tags: ['@smoke', '@accounts-1'], file: 'smoke/SM-0001-fixture.spec.ts' };
test('empty selection and duplicate product IDs are errors', () => {
  expect(() => selectProductIds([item], { grep: /SM-9999 / })).toThrow('нет тестов');
  expect(() => selectProductIds([item, item], {})).toThrow('повтор ID SM-0001');
  expect(selectProductIds([item], { grep: /@smoke/g })).toEqual(['SM-0001']);
});

test('multi-account tests and regress use the required accounts and project', () => {
  const catalog = [
    { ...item, tags: ['@smoke', '@accounts-2'], projects: ['chromium', 'webkit'] },
    { id: 'RG-0001', title: 'RG-0001 Example', tags: ['@regress', '@accounts-3'], file: 'regress/RG-0001-fixture.spec.ts', projects: ['chromium'] },
  ];
  expect(makeRunPlan(catalog, { browsers: ['webkit'] })).toMatchObject({
    browsers: ['webkit', 'chromium'],
    expected: [{ id: 'SM-0001', project: 'webkit' }, { id: 'RG-0001', project: 'chromium' }],
    additionalAccounts: [2, 3],
  });
  expect(makeRunPlan(catalog, { browsers: ['webkit'], only: 'smoke' }).additionalAccounts).toEqual([2]);
  expect(() => makeRunPlan([{ ...catalog[0], tags: ['@smoke', '@accounts-4'] }], { browsers: ['webkit'] })).toThrow('@accounts-N');
});

test('Runner rejects an author case that disappeared from real Playwright discovery', () => {
  const root = join(import.meta.dir, '../..');
  const fixture = mkdtempSync(join(tmpdir(), 'r7-catalog-'));
  try {
    for (const folder of ['automation', 'tests']) cpSync(join(root, folder), join(fixture, folder), { recursive: true });
    copyFileSync(join(root, 'playwright.config.ts'), join(fixture, 'playwright.config.ts'));
    symlinkSync(join(root, 'node_modules'), join(fixture, 'node_modules'), 'dir');
    const file = join(fixture, 'tests/web-pc/smoke/SM-0006-search-input.spec.ts');
    writeFileSync(file, readFileSync(file, 'utf8').replace("'@smoke', ", ''));
    const result = Bun.spawnSync([process.execPath, '--no-env-file', 'automation/runner/run.ts', '--list', '-g', 'SM-0001 '], {
      cwd: fixture,
      env: { PATH: process.env.PATH },
      timeout: 10_000,
    });
    expect(result.exitCode).toBe(1);
    expect(result.stderr.toString()).toContain('В каталоге Playwright отсутствуют обязательные тесты: SM-0006');
  } finally {
    rmSync(fixture, { force: true, recursive: true });
  }
});
