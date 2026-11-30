import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProductCatalog, makeRunPlan } from '../runner/run';
import { webPcTests } from '../catalog/entries';
import { selectProductIds } from '../runner/selection';

test('Playwright discovers the registered product IDs, with setup as a separate role', async () => {
  const catalog = await loadProductCatalog();
  expect(selectProductIds(catalog, {}).sort()).toEqual(webPcTests.filter(test => test.role !== 'setup').map(test => test.id).sort());
  for (const item of catalog) {
    expect([...item.projects].sort()).toEqual(['chrome', 'chromium', 'edge', 'firefox', 'webkit', 'yandex']);
  }
  expect(selectProductIds(catalog, { grep: /SM-0001 / })).toEqual(['SM-0001']);
  expect(selectProductIds(catalog, { only: 'smoke' }).sort()).toEqual(webPcTests.filter(test => test.role === 'smoke').map(test => test.id).sort());
  expect(selectProductIds(catalog, { ids: ['SM-0003', 'SM-0001', 'SM-0003'] })).toEqual(['SM-0001', 'SM-0003']);
  expect(selectProductIds(catalog, { ids: ['SM-0000'] })).toEqual([]);
  expect(() => selectProductIds([item], { ids: ['SM-0001', 'RG-0999'] })).toThrow('RG-0999');
  expect(() => selectProductIds(catalog, { ids: [''] })).toThrow('--ids');
  expect(() => selectProductIds(catalog, { ids: ['SM-0002'], only: 'regress' })).toThrow('--ids');
  expect(makeRunPlan(catalog, { browsers: ['firefox'], grep: /SM-0001 / })).toMatchObject({
    setupId: 'SM-0000',
    expected: [{ id: 'SM-0001', project: 'firefox' }],
    browsers: ['firefox'],
    setupProjects: ['setup-firefox'],
    additionalAccounts: [],
  });
});

const item = { id: 'SM-0001', title: 'SM-0001 Чаты', tags: ['@smoke', '@accounts-1'], file: 'smoke/SM-0001-fixture.spec.ts' };
test('empty selection and duplicate product IDs are errors', () => {
  expect(() => selectProductIds([item], { only: 'regress' })).toThrow('нет тестов');
  expect(() => selectProductIds([item], { grep: /SM-9999 / })).toThrow('нет тестов');
  expect(() => selectProductIds([item, item], {})).toThrow('повтор ID SM-0001');
  expect(selectProductIds([item], { grep: /@smoke/g })).toEqual(['SM-0001']);
});

test('plan sorts case IDs before preserving deduplicated browser order', () => {
  const catalog = [
    { id: 'RG-0001', title: 'RG-0001 Example', tags: ['@regress', '@accounts-3'], file: 'regress/RG-0001-fixture.spec.ts', projects: ['webkit', 'firefox'] },
    { ...item, tags: ['@smoke', '@accounts-2'], projects: ['webkit', 'firefox'] },
  ];
  expect(makeRunPlan(catalog, { browsers: ['webkit', 'firefox', 'webkit'], ids: ['RG-0001', 'SM-0001', 'RG-0001'] })).toMatchObject({
    browsers: ['webkit', 'firefox'],
    expectedProductIds: ['SM-0001', 'RG-0001'],
    expected: [
      { id: 'SM-0001', project: 'webkit' }, { id: 'SM-0001', project: 'firefox' },
      { id: 'RG-0001', project: 'webkit' }, { id: 'RG-0001', project: 'firefox' },
    ],
    additionalAccounts: [2, 3],
    accountCounts: { 'SM-0001': 2, 'RG-0001': 3 },
  });
  expect(makeRunPlan(catalog, { browsers: ['webkit'], only: 'smoke' }).additionalAccounts).toEqual([2]);
  expect(() => makeRunPlan([{ ...catalog[1], tags: ['@smoke', '@accounts-4'] }], { browsers: ['webkit'] })).toThrow('@accounts-N');
});

test('Runner rejects an author case that disappeared from real Playwright discovery', () => {
  const root = join(import.meta.dir, '../..');
  const fixture = mkdtempSync(join(tmpdir(), 'r7-catalog-'));
  try {
    for (const folder of ['automation', 'tests']) cpSync(join(root, folder), join(fixture, folder), { recursive: true });
    for (const file of ['playwright.config.ts', 'package.json']) copyFileSync(join(root, file), join(fixture, file));
    symlinkSync(join(root, 'node_modules'), join(fixture, 'node_modules'), 'dir');
    const file = join(fixture, 'tests/web-pc/smoke/SM-0006-search-input.spec.ts');
    writeFileSync(file, readFileSync(file, 'utf8').replace("'@smoke', ", ''));
    // Keep a correctly registered file that Playwright excludes solely for the missing tag.
    const manifestPath = join(fixture, 'automation/catalog/web-pc.json');
    const catalog = JSON.parse(readFileSync(manifestPath, 'utf8'));
    catalog.tests.find((item: { id: string }) => item.id === 'SM-0006').sourceSha256 =
      createHash('sha256').update(readFileSync(file)).digest('hex');
    writeFileSync(manifestPath, JSON.stringify(catalog));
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
