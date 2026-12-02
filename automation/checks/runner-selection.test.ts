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

test('engine-mode lists each Playwright project once for all browser targets', () => {
  const result = Bun.spawnSync([process.execPath, '--no-env-file', 'automation/runner/run.ts',
    '--engine-mode', '--browsers', 'all', '--list', '--ids', 'SM-0001'], {
    cwd: join(import.meta.dir, '../..'),
    env: { PATH: process.env.PATH, R7_NO_DOTENV: '1' },
    timeout: 10_000,
  });
  const output = result.stdout.toString();
  expect(result.exitCode, result.stderr.toString()).toBe(0);
  expect(output).toContain('Chrome → Chromium, Edge → Chromium, Yandex → Chromium, Firefox → Firefox, Safari → WebKit');
  expect(output.match(/  \[([^\]]+)\] ›/g)).toEqual([
    '  [setup-chromium] ›', '  [setup-firefox] ›', '  [setup-webkit] ›',
    '  [chromium] ›', '  [firefox] ›', '  [webkit] ›',
  ]);
});

test('explicit diagnostic Chromium still lists its project without selecting a registry column', () => {
  const result = Bun.spawnSync([process.execPath, '--no-env-file', 'automation/runner/run.ts',
    '--engine-mode', '--browsers', 'chromium', '--list', '--ids', 'SM-0000'], {
    cwd: join(import.meta.dir, '../..'),
    env: { PATH: process.env.PATH, R7_NO_DOTENV: '1' },
    timeout: 10_000,
  });
  const output = result.stdout.toString();
  expect(result.exitCode, result.stderr.toString()).toBe(0);
  expect(output).toContain('[setup-chromium]');
  expect(output).not.toContain('Цели реестра');
});

test('Docker engine preflight reports the selected engines and image verification', () => {
  const script = `
    import { main } from './automation/runner/run.ts';
    await main(['--engine-mode', '--browsers', 'edge,yandex,safari', '--check-env'], async ids =>
      ids.map(id => ({ id, status: 'blocked', reason: 'fixture' })));
  `;
  const result = Bun.spawnSync([process.execPath, '--no-env-file', '--eval', script], {
    cwd: join(import.meta.dir, '../..'),
    env: { PATH: process.env.PATH, R7_NO_DOTENV: '1', R7_RUNNER_RUNTIME: 'docker' },
  });
  expect(result.exitCode, result.stderr.toString()).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toMatchObject({
    engineTargets: { version: 1, targets: ['edge', 'yandex', 'safari'] },
    browsers: [{ id: 'chromium' }, { id: 'webkit' }],
    dockerExecution: { verified: false, reason: expect.any(String) },
  });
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
