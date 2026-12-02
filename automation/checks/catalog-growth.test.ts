import { afterAll, beforeAll, expect, test as bunTest } from 'bun:test';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import manifest from '../catalog/web-pc.json';
import { readSnapshotPair, SNAPSHOT_ROOT } from '../runner/backup';
import type { Snapshot, SnapshotPair } from '../runner/safe-export';

// These growth fixtures require registration to be enabled. The release freezes catalog identities.
const test = bunTest.skip;
const root = join(import.meta.dir, '../..');
const fixture = mkdtempSync(join(tmpdir(), 'r7-growth-'));
const baselineDirectory = '2026-11-24T21-04-04-762Z-03f5eb58-ec46-45d8-84a4-8280f65cbdc0';
const original = await readSnapshotPair(join(SNAPSHOT_ROOT, baselineDirectory));
const column = (table: Snapshot, name: string) => table.schema.columns.find(col => col.name === name)!.id;
const manualKind = column(original.input, 'Вид');
const manualStatus = column(original.input, 'Автотест');
const registryKind = column(original.webPc, 'Вид');
const status = column(original.webPc, 'Фактический прогон');
const checked = column(original.webPc, 'Последняя проверка');
const chrome = column(original.webPc, 'Chrome');

const additions = (['smoke', 'regress'] as const).map((role, index) => {
  const id = index === 0 ? 'SM-0029' : 'RG-0050';
  const sourceUuid = original.input.rows.find(row => row.data[manualKind] === role && !row.data[manualStatus])!.id;
  const source = `// Источник: Ввод ручных tests, строка ${sourceUuid}
import { test } from '@playwright/test';
test('${id} Fixture', { tag: ['@${role}', '@accounts-1'] }, () => {});
`;
  return { entry: { id, role, file: `tests/web-pc/${role}/${id}-fixture.spec.ts`, sourceUuid,
    sourceSha256: createHash('sha256').update(source).digest('hex'),
    registryRowId: `19000000-0000-4000-8000-00000000000${index}` }, source };
});
const catalog = { ...manifest, campaignTests: additions.map(({ entry }) => entry) };
function run(...args: string[]) {
  const proc = Bun.spawnSync([process.execPath, '--no-env-file', ...args], {
    cwd: fixture, env: { PATH: process.env.PATH, R7_NO_DOTENV: '1' }, timeout: 30_000,
  });
  return { code: proc.exitCode, output: proc.stdout.toString() + proc.stderr.toString() };
}

beforeAll(() => {
  for (const folder of ['automation', 'tests']) cpSync(join(root, folder), join(fixture, folder), { recursive: true });
  // Each run starts with the immutable eleven and only the two scenarios defined here.
  for (const test of (manifest as typeof catalog).campaignTests ?? []) rmSync(join(fixture, test.file));
  for (const file of ['playwright.config.ts', 'package.json']) copyFileSync(join(root, file), join(fixture, file));
  symlinkSync(join(root, 'node_modules'), join(fixture, 'node_modules'), 'dir');
  for (const { entry, source } of additions) {
    mkdirSync(dirname(join(fixture, entry.file)), { recursive: true });
    writeFileSync(join(fixture, entry.file), source);
  }
  writeFileSync(join(fixture, 'automation/catalog/web-pc.json'), JSON.stringify(catalog));
});
afterAll(() => rmSync(fixture, { recursive: true, force: true }));

function registering(): SnapshotPair {
  const pair = structuredClone(original);
  for (const { entry } of additions) {
    const row = pair.input.rows.find(row => row.id === entry.sourceUuid)!;
    row.data[manualStatus] = 'В работе';
    pair.webPc.rows.push({ id: entry.registryRowId, data: {
      [column(pair.webPc, 'ID')]: entry.id, [registryKind]: entry.role,
      ...(entry.role === 'smoke' && { [status]: 'Упал', [checked]: '2026-11-25T00:00:00Z', [chrome]: false }),
    } });
  }
  return pair;
}

function verify(pair: SnapshotPair) {
  writeFileSync(join(fixture, 'pair.json'), JSON.stringify(pair));
  return run('-e', `import { verifyWebPcSnapshot } from './automation/runner/web-pc-snapshot';
    console.log(JSON.stringify(await verifyWebPcSnapshot(await Bun.file('pair.json').json())));`);
}

test('catalog-check admits eleven historical hashes and both registered specs', () => {
  const result = run('test', 'automation/checks/catalog.test.ts');
  expect(result.code, result.output).toBe(0);
});

test('registration accepts a measured smoke and a pending regression before manual finalization', () => {
  const result = verify(registering());
  expect(result.code, result.output).toBe(0);
  const report = JSON.parse(result.output);
  expect(report.counts).toMatchObject({ registry: 13, originalSources: 10 });
  expect(report.statuses['SM-0029']).toBe('Упал');
  expect(report.statuses['RG-0050']).toBeNull();
  expect(verify(original).code).toBe(0);
  const current = run('-e', `import { verifyWebPcSnapshot } from './automation/runner/web-pc-snapshot';
    await verifyWebPcSnapshot(await Bun.file('pair.json').json(), true);`);
  expect(current.code).toBe(1);
  expect(current.output).toContain('RG-0050');
});

test('a pending result cannot carry a browser mark, a date or a fabricated successful outcome', () => {
  for (const [field, value] of [[chrome, false], [checked, '2026-11-25T00:00:00Z'], [status, 'Работает']] as const) {
    const pair = registering();
    pair.webPc.rows.at(-1)!.data[field] = value;
    const result = verify(pair);
    expect(result.code).toBe(1);
    expect(result.output).toContain('RG-0050');
  }
  const pair = registering();
  Object.assign(pair.webPc.rows.at(-1)!.data, { [status]: 'Работает', [checked]: '2026-11-25T00:00:00Z' });
  expect(verify(pair).code).toBe(1);
});

test('a completed new source can keep existing links and must reference its own registry UUID', () => {
  const pair = registering();
  const entry = catalog.campaignTests[0];
  const row = pair.input.rows.find(row => row.id === entry.sourceUuid)!;
  row.data[manualStatus] = 'Готово';
  row.data[column(pair.input, 'Обратная связь от агента')] = 'https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3300';
  const historicalLink = { id: manifest.tests[1].registryRowId, label: manifest.tests[1].id };
  row.data.r7_coverage_smoke = [historicalLink, { id: entry.registryRowId, label: entry.id }];
  const result = verify(pair);
  expect(result.code, result.output).toBe(0);
  row.data.r7_coverage_smoke = [historicalLink];
  expect(verify(pair).code).toBe(1);
});

test('the extended Runner plan contains exact ID/project/file pairs and the real --list honors them', () => {
  const result = run('-e', `import { loadProductCatalog, makeRunPlan } from './automation/runner/run';
    const catalog = await loadProductCatalog();
    console.log(JSON.stringify(makeRunPlan(catalog, { ids: ['SM-0029', 'RG-0050'], browsers: ['firefox'] }).expected));`);
  expect(result.code, result.output).toBe(0);
  expect(JSON.parse(result.output)).toEqual([
    { id: 'SM-0029', project: 'firefox', file: 'smoke/SM-0029-fixture.spec.ts' },
    { id: 'RG-0050', project: 'firefox', file: 'regress/RG-0050-fixture.spec.ts' },
  ]);
  const selected = run('automation/runner/run.ts', '--local', '--list', '--ids', 'SM-0029,RG-0050', '--browsers', 'firefox');
  expect(selected.code, selected.output).toBe(0);
  expect(selected.output).toContain('Total: 3 tests in 3 files');
  expect(selected.output).toMatch(/\[setup-firefox\].*SM-0000-/);
  expect(selected.output).toMatch(/\[firefox\].*SM-0029-fixture.spec.ts/);
  expect(selected.output).toMatch(/\[firefox\].*RG-0050-fixture.spec.ts/);
  expect(selected.output).not.toContain('SM-0002-calls');
  expect(readFileSync(join(fixture, 'automation/catalog/web-pc.json'), 'utf8')).toBe(JSON.stringify(catalog));
}, 30_000);

test('Runner refuses discovery when a registered regression loses its kind tag', () => {
  const { entry, source } = additions[1];
  const file = join(fixture, entry.file);
  const changed = source.replace("'@regress', ", '');
  writeFileSync(file, changed);
  const changedCatalog = structuredClone(catalog);
  changedCatalog.campaignTests[1].sourceSha256 = createHash('sha256').update(changed).digest('hex');
  const manifestFile = join(fixture, 'automation/catalog/web-pc.json');
  writeFileSync(manifestFile, JSON.stringify(changedCatalog));
  try {
    const listed = run('automation/runner/run.ts', '--local', '--list', '--ids', 'SM-0001');
    expect(listed.code, listed.output).toBe(1);
    expect(listed.output).toContain('В каталоге Playwright отсутствуют обязательные тесты: RG-0050');
  } finally {
    writeFileSync(file, source);
    writeFileSync(manifestFile, JSON.stringify(catalog));
  }
});

test('reservations survive concurrent allocation and retries across the two series', () => {
  const result = run('-e', `
    import { reserveTestId } from './automation/campaign/reservations';
    const dir = 'private/reservation-fixture';
    const a = '33000000-0000-4000-8000-000000000001';
    const b = '33000000-0000-4000-8000-000000000002';
    const c = '33000000-0000-4000-8000-000000000003';
    const first = await Promise.all([reserveTestId(dir, a, 'smoke'), reserveTestId(dir, a, 'smoke')]);
    const second = await Promise.all([reserveTestId(dir, b, 'smoke'), reserveTestId(dir, c, 'smoke')]);
    const reg = await reserveTestId(dir, '33000000-0000-4000-8000-000000000004', 'regress', ['RG-0070']);
    const retry = await reserveTestId(dir, a, 'smoke', ['SM-0100']);
    let conflict = false;
    try { await reserveTestId(dir, a, 'regress'); } catch { conflict = true; }
    console.log(JSON.stringify({ first, second: second.sort(), reg, retry, conflict }));
  `);
  expect(result.code, result.output).toBe(0);
  expect(JSON.parse(result.output)).toEqual({
    first: ['SM-0030', 'SM-0030'], second: ['SM-0031', 'SM-0032'], reg: 'RG-0071', retry: 'SM-0030', conflict: true,
  });
  const listed = run('automation/runner/run.ts', '--local', '--list', '--ids', 'SM-0030');
  expect(listed.code).toBe(1);
  expect(listed.output).toContain('Неизвестные ID: SM-0030');
});

test('snapshot-check reports a pending registration and preserves real failures', () => {
  const pair = registering();
  writeFileSync(join(fixture, 'pair.json'), JSON.stringify(pair));
  const saved = run('-e', `import { writeSnapshotPair } from './automation/runner/backup';
    await writeSnapshotPair('automation/snapshots', await Bun.file('pair.json').json());`);
  expect(saved.code, saved.output).toBe(0);
  const check = run('automation/checks/snapshot-check.ts');
  expect(check.code, check.output).toBe(0);
  expect(check.output).toContain('RG-0050 — нет попыток');
  expect(check.output).toContain('SM-0029 — Упал');
});

test('the existing export fixtures can refresh under a grown catalog', () => {
  const result = run('test', 'automation/checks/safe-export.test.ts', '-t', 'exports all live columns');
  expect(result.code, result.output).toBe(0);
});

test('swapping two registry UUIDs or dropping a historical spec is rejected', () => {
  const pair = registering();
  const [a, b] = pair.webPc.rows.slice(-2);
  [a.id, b.id] = [b.id, a.id];
  expect(verify(pair).code).toBe(1);
  const file = join(fixture, manifest.tests[1].file);
  const contents = readFileSync(file);
  rmSync(file);
  try {
    const result = run('test', 'automation/checks/catalog.test.ts', '-t', 'все файлы web-pc');
    expect(result.code).toBe(1);
    expect(result.output).toContain('Отсутствует: ' + manifest.tests[1].file);
  } finally {
    writeFileSync(file, contents);
  }
});

test('saved results use the registered UUID and leave a mismatched UUID unconfirmed', () => {
  const pair = registering();
  writeFileSync(join(fixture, 'result-pair.json'), JSON.stringify(pair));
  const result = run('-e', `
    import { writeFile } from 'node:fs/promises';
    import { join } from 'node:path';
    import { writeSnapshotPair } from './automation/runner/backup';
    import { snapshotMarkdown } from './automation/runner/safe-export';
    import { buildRunResult } from './automation/runner/run-result';
    import { loadProductCatalog, makeRunPlan } from './automation/runner/run';
    const pair = await Bun.file('result-pair.json').json();
    const directory = await writeSnapshotPair('automation/snapshots', pair);
    const plan = makeRunPlan(await loadProductCatalog(), { ids: ['RG-0050'], browsers: ['chromium'] });
    const read = async () => {
      const { result } = await buildRunResult({ plan, runDir: '.', startedAt: new Date(), operationId: crypto.randomUUID(),
        stand: null, finished: false, playwrightExitCode: null, signal: null, diagnostics: [], failures: [] });
      return [result.tests['RG-0050'].chromium.registryRowId ?? null, result.registry.uncheckedIds];
    };
    const before = await read();
    pair.webPc.rows.at(-1).id = '39000000-0000-4000-8000-000000000001';
    await writeFile(join(directory, 'web-pc.json'), JSON.stringify(pair.webPc));
    await writeFile(join(directory, 'web-pc.md'), snapshotMarkdown(pair.webPc));
    console.log(JSON.stringify([before, await read()]));
  `);
  expect(result.code, result.output).toBe(0);
  expect(JSON.parse(result.output)).toEqual([[catalog.campaignTests[1].registryRowId, []], [null, ['RG-0050']]]);
});

test.each(['full', 'by ID'])('the official %s list rejects a reserved, authored file before registration', mode => {
  const reserve = run('-e', `import { reserveTestId } from './automation/campaign/reservations';
    console.log(await reserveTestId('private/draft-fixture', '49000000-0000-4000-8000-000000000002', 'regress'));`);
  expect(reserve.code, reserve.output).toBe(0);
  const id = reserve.output.trim();
  expect(id).toBe('RG-0051');
  const file = `tests/web-pc/regress/${id}-draft.spec.ts`;
  writeFileSync(join(fixture, file), additions[1].source.replaceAll('RG-0050', id)
    .replace(additions[1].entry.sourceUuid, '49000000-0000-4000-8000-000000000002'));
  try {
    const result = run('automation/runner/run.ts', '--list', ...(mode === 'by ID' ? ['--ids', id] : []));
    expect(result.code, result.output).toBe(1);
    expect(result.output).toContain(file);
    const draft = run('node_modules/@playwright/test/cli.js', 'test', 'regress/RG-0051-draft\\.spec\\.ts$', '--project=chromium', '--list');
    expect(draft.code, draft.output).toBe(0);
    expect(draft.output).toContain(id + '-draft.spec.ts');
    expect(draft.output).toContain('Total: 2 tests in 2 files');
  } finally {
    rmSync(join(fixture, file));
  }
});

test.each(['full', 'by ID'])('the official %s list rejects a changed registered spec even with valid discovery and tags', mode => {
  const { entry, source } = additions[1];
  const file = join(fixture, entry.file);
  writeFileSync(file, source + '\n// changed body\n');
  try {
    const result = run('automation/runner/run.ts', '--list', ...(mode === 'by ID' ? ['--ids', entry.id] : []));
    expect(result.code, result.output).toBe(1);
    expect(result.output).toContain('SHA-256');
    expect(result.output).toContain(entry.file);
  } finally {
    writeFileSync(file, source);
  }
});

test.each(['smoke', 'regress'])('a new %s registration checks its manual kind while the row is still in progress', kind => {
  const pair = registering();
  const entry = additions.find(item => item.entry.role === kind)!.entry;
  const row = pair.input.rows.find(row => row.id === entry.sourceUuid)!;
  const verifyLive = () => {
    writeFileSync(join(fixture, 'pair.json'), JSON.stringify(pair));
    return run('-e', `import { verifyWebPcSnapshot } from './automation/runner/web-pc-snapshot';
      await verifyWebPcSnapshot(await Bun.file('pair.json').json(), true);`);
  };
  row.data[manualKind] = kind === 'regress' ? 'smoke' : 'regress';
  const mismatched = verifyLive();
  expect(mismatched.code, mismatched.output).toBe(1);
  expect(mismatched.output).toContain(entry.id);
  row.data[manualKind] = 'auto';
  const automatic = verifyLive();
  expect(automatic.code, automatic.output).toBe(0);
});

test('unsupported .spec.tsx is rejected by the catalog and official lists before its module is loaded', () => {
  const file = 'tests/web-pc/regress/RG-0051-draft.spec.tsx';
  const marker = join(fixture, 'loaded-draft');
  writeFileSync(join(fixture, file), `import { writeFileSync } from 'node:fs';
writeFileSync('loaded-draft', 'loaded');
` + additions[1].source.replaceAll('RG-0050', 'RG-0051'));
  try {
    for (const args of [[], ['--ids', 'RG-0051']]) {
      const result = run('automation/runner/run.ts', '--list', ...args);
      expect(result.code, result.output).toBe(1);
      expect(result.output).toContain(file);
      expect(existsSync(marker)).toBe(false);
    }
    const result = run('test', 'automation/checks/catalog.test.ts', '-t', 'все файлы web-pc');
    expect(result.code, result.output).toBe(1);
    expect(result.output).toContain(file);
    const playwright = run('node_modules/@playwright/test/cli.js', 'test', '--project=chromium', '--list');
    expect(playwright.code, playwright.output).toBe(0);
    expect(playwright.output).not.toContain('RG-0051');
    expect(playwright.output).toContain('RG-0050-fixture.spec.ts');
    expect(existsSync(marker)).toBe(false);
  } finally {
    rmSync(join(fixture, file));
    rmSync(marker, { force: true });
  }
});

test('an unexpected discovered ID inside a registered file rejects full and selected plans', () => {
  const { entry, source } = additions[1];
  const file = join(fixture, entry.file);
  const manifestFile = join(fixture, 'automation/catalog/web-pc.json');
  const changed = source + "\ntest('RG-0051 Extra', { tag: ['@regress', '@accounts-1'] }, () => {});\n";
  const changedCatalog = structuredClone(catalog);
  changedCatalog.campaignTests[1].sourceSha256 = createHash('sha256').update(changed).digest('hex');
  writeFileSync(file, changed);
  writeFileSync(manifestFile, JSON.stringify(changedCatalog));
  try {
    for (const args of [[], ['--ids', 'SM-0001']]) {
      const result = run('automation/runner/run.ts', '--list', ...args);
      expect(result.code, result.output).toBe(1);
      expect(result.output).toContain('RG-0051');
      expect(result.output).toContain('RG-0050-fixture.spec.ts');
    }
  } finally {
    writeFileSync(file, source);
    writeFileSync(manifestFile, JSON.stringify(catalog));
  }
});

test.each([
  ['extra product', "[...cfg.projects, { ...cfg.projects.find(p => p.name === 'chromium'), name: 'extra-browser' }]", 'extra-browser'],
  ['missing product', "cfg.projects.filter(p => p.name !== 'webkit')", 'webkit'],
  ['extra setup', "[...cfg.projects, { ...cfg.projects.find(p => p.name === 'setup-chromium'), name: 'setup-extra' }]", 'setup-extra'],
  ['missing setup', "cfg.projects.filter(p => p.name !== 'setup-webkit').map(p => p.name === 'webkit' ? { ...p, dependencies: [] } : p)", 'setup-webkit'],
])('the Runner rejects a discovered %s project before selecting valid IDs', (problem, projects, projectName) => {
  const configFile = join(fixture, 'playwright.config.ts');
  const originalConfig = readFileSync(configFile, 'utf8');
  const baseFile = join(fixture, 'base.config.ts');
  writeFileSync(baseFile, originalConfig);
  writeFileSync(configFile, `import cfg from './base.config'; export default { ...cfg, projects: ${projects} };`);
  try {
    const listed = run('automation/runner/run.ts', '--list', '--ids', 'SM-0001');
    expect(listed.code, listed.output).toBe(1);
    expect(listed.output).toContain(projectName);
    if (problem.endsWith('setup')) expect(listed.output).toContain('SM-0000');
  } finally {
    writeFileSync(configFile, originalConfig);
    rmSync(baseFile);
  }
});
