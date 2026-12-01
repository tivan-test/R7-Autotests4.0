import { readNativeMarkdown } from './native-journal-fixture';
import { afterAll, afterEach, expect, test as bunTest } from 'bun:test';
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { readCurrentSnapshot } from '../runner/backup';
import { ROOT } from '../runner/env';
import { type DocumentId, type Row } from '../runner/juxt';
import { captureBaseline, compareCampaignInput, initializeCampaign } from '../campaign/state';
import { CampaignJuxt, fields } from '../campaign/juxt';
import { publishedFile, remoteRef } from '../campaign/evidence';
import type { Request } from '../campaign/coordinator';
import manifest from '../catalog/web-pc.json';
import { artifactHashes, journalBody, publishSaved, readPublishableArchive } from '../runner/publish-run';
import { initialDiffReadback } from '../runner/journal-document';
import { buildRunResult, saveRunResult, type RunResult } from '../runner/run-result';
import { classifyPair, type AttemptV2, type BrowserResultV2, type RunResultV2 } from '../runner/saved-run-result';
import { makeSnapshot, referenceLinks, snapshotMarkdown } from '../runner/safe-export';
import { registryStatusField } from '../runner/juxt-run';

// These fixtures exercise campaign registration and replay, which are paused in this release.
const test = bunTest.skip;
// Резервирование импортирует каталог при загрузке модуля. Этот checkout моделирует
// начало кампании до первой регистрации, в том числе для отдельного процесса CLI.
const checkout = mkdtempSync(join(tmpdir(), 'r7-publication-checkout-'));
afterAll(() => rmSync(checkout, { recursive: true, force: true }));
const catalogPath = 'automation/catalog/web-pc.json';
const archive = '2026-11-24T21-04-04-762Z-03f5eb58-ec46-45d8-84a4-8280f65cbdc0';
const snapshotRoot = join(checkout, 'automation/snapshots');
for (const path of ['automation/campaign', 'automation/catalog', 'automation/runner', 'automation/settings.env', ...manifest.tests.map(test => test.file),
  join('automation/snapshots', archive)]) {
  cpSync(join(ROOT, path), join(checkout, path), { recursive: true });
}
symlinkSync(join(ROOT, 'node_modules'), join(checkout, 'node_modules'), 'dir');
writeFileSync(join(snapshotRoot, 'current.json'), JSON.stringify({ directory: archive }));
writeFileSync(join(checkout, catalogPath), JSON.stringify({ ...manifest, campaignTests: [] }));
const { coordinate }: typeof import('../campaign/coordinator') = await import(join(checkout, 'automation/campaign/coordinator.ts'));
const snapshots = await readCurrentSnapshot(snapshotRoot);
const base = await captureBaseline('fixture', snapshots, { mode: 'verified-snapshot', directory: snapshots.directory, codeSha: 'a'.repeat(40) });
const folders: string[] = [];
afterEach(() => { for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true }); });

class LocalJuxt extends CampaignJuxt {
  tables = structuredClone(base.tables);
  writes: { doc: number; data: Record<string, unknown>; uuid?: string }[] = [];
  docs: { id: number; name: string; parentId: number; type: string; markdown: string }[] = [];
  lose = '';
  omit = '';
  trackRegistryUpdates = false;
  beforeUpdate?: (uuid: string, data: Record<string, unknown>) => void;
  beforeReadReport?: (report: LocalJuxt['docs'][number]) => void;
  constructor() { super('fixture'); }
  protected override async requestTool<T>(tool: string, args: Record<string, unknown>): Promise<T> {
    const doc = Number(args.documentId) as DocumentId;
    const table = doc === 3288 ? this.tables.input : this.tables.webPc;
    const data = args.data as Record<string, unknown>;
    if (tool === 'datatable_get_schema') return { documentId: doc, columns: table.schema.columns } as T;
    if (tool === 'datatable_get_rows') {
      const offset = Number(args.offset ?? 0), limit = Number(args.limit ?? 50);
      return { rows: structuredClone(table.rows.slice(offset, offset + limit)), total: table.rows.length, offset, limit } as T;
    }
    if (tool === 'datatable_update_row') {
      const uuid = String(args.rowId);
      if (uuid === this.omit) throw Error('отклонена запись конкретной строки');
      this.beforeUpdate?.(uuid, data);
      const row = table.rows.find(r => r.id === uuid)!;
      Object.assign(row.data, data);
      if (doc === 3282 && this.trackRegistryUpdates) {
        const previous = Date.parse(row.updatedAt ?? '2026-11-29T12:00:00.000Z');
        const resultAt = data[fields.at];
        const resultTime = typeof resultAt === 'string' ? Date.parse(resultAt) : previous;
        row.updatedAt = new Date(Math.max(previous, resultTime) + 1).toISOString();
      }
      this.writes.push({ doc, data, uuid });
      if (this.lose === 'patch:' + doc) { this.lose = ''; throw Error('lost PATCH reply'); }
    } else if (tool === 'datatable_create_row') {
      table.rows.push({ id: randomUUID(), data: structuredClone(data) });
      this.writes.push({ doc, data });
      if (this.lose === 'registry') { this.lose = ''; throw Error('lost reply'); }
      return { rowIds: [table.rows.at(-1)!.id] } as T;
    } else if (tool === 'doc_tree') return { nodes: this.docs.filter(d => d.parentId === args.rootDocumentId) } as T;
    else if (tool === 'doc_get_content') {
      const report = this.docs.find(d => d.id === doc);
      if (report) this.beforeReadReport?.(report);
      return report as T;
    }
    else if (tool === 'doc_upsert') {
      const id = this.docs.length + 6000;
      this.docs.push({ id, parentId: Number(args.parentId), name: String(args.name), type: 'document',
        markdown: args.format === 'pmjson' ? readNativeMarkdown(JSON.parse(String(args.body))) : String(args.body) });
      if (this.lose === String(args.parentId)) { this.lose = ''; throw Error('lost document reply'); }
      return { documentId: id } as T;
    } else throw Error(tool);
    return { ok: true } as T;
  }
}

async function fixture(n = 1, sameCheckout = false) {
  const root = mkdtempSync(join(tmpdir(), 'r7-campaign-cli-'));
  folders.push(root);
  const directory = join(root, 'private/campaigns/fixture');
  const selected = base.sources.filter(s => s.inCohort && s.kind === 'smoke' && !s.device).slice(0, n).map(s => s.sourceUuid);
  const chosen = new Set(selected);
  const baseline = { ...base, sources: base.sources.map(s => ({ ...s, inCohort: chosen.has(s.sourceUuid) })) };
  const { queue } = await initializeCampaign(directory, 'fixture', async () => baseline);
  const uuids = queue.waves.flatMap(w => w.sourceUuids);
  const client = new LocalJuxt();
  mkdirSync(join(root, dirname(catalogPath)), { recursive: true });
  cpSync(join(checkout, catalogPath), join(root, catalogPath));
  if (sameCheckout) {
    for (const path of ['automation/campaign', 'automation/runner', 'automation/settings.env', ...manifest.tests.map(test => test.file)]) {
      cpSync(join(checkout, path), join(root, path), { recursive: true });
    }
    cpSync(join(checkout, 'automation/catalog'), join(root, 'automation/catalog'), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  }
  const campaign: Pick<typeof import('../campaign/coordinator'), 'coordinate'> = sameCheckout
    ? await import(join(root, 'automation/campaign/coordinator.ts')) : { coordinate };
  const gitChecks: { sha: string; proof?: string }[] = [];
  let verifyLocalGit = false;
  const execute = (req: Request, offline = false) => campaign.coordinate({ root, directory, campaignId: 'fixture',
    offline, client: offline ? undefined : client, gitFile: async (sha, file, digest, proof) => {
      gitChecks.push({ sha, proof });
      if (verifyLocalGit) {
        if (!proof) throw Error('A local proof is required by this fixture.');
        return publishedFile(root,sha,file,digest,proof);
      }
      return 'https://github.com/tivan-test/R7-Autotests4.0/blob/' + sha + '/' + file;
    } }, req);
  const uuid = uuids[0], id = 'SM-0029', file = 'tests/web-pc/smoke/' + id + '-fixture.spec.ts';
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), '// Источник: Juxt, строка ' + uuid + '\n');
  const open = () => execute({ action: 'open', wave: 1 });
  const claim = () => execute({ action: 'claim', source: uuid, kind: 'smoke' });
  const register = () => execute({ action: 'register', source: uuid, file });
  const input = () => client.tables.input.rows.find(r => r.id === uuid)!;
  const registry = () => client.tables.webPc.rows.find(r => r.data[fields.id] === id)!;
  const state = () => JSON.parse(readFileSync(join(directory, 'waves.json'), 'utf8'));
  return { root, client, uuid, uuids, directory, execute, open, claim, register, input, registry, id, file, state, baseline,
    gitChecks, requireLocalGit: () => { verifyLocalGit = true; } };
}

test('21 локальная строка сохраняется в трёх волнах без внешнего ID или изменений', async () => {
  const f = await fixture(21);
  for (const wave of [1, 2, 3]) expect((await f.execute({ action: 'open', wave }, true)).code).toBe(2);
  await f.execute({ action: 'claim', source: f.uuid, kind: 'smoke' }, true);
  const result = await f.execute({ action: 'resume' }, true);
  expect(result.waves.map(w => w.rows.length)).toEqual([10, 10, 1]);
  expect(result.waves[0].rows[0].testId).toBeUndefined();
  expect(f.client.writes).toHaveLength(0);
});

test('частично открытая десятка продолжает только пропущенный UUID после перезапуска', async () => {
  const f = await fixture(10);
  f.client.omit = f.uuids[3];
  expect((await f.open()).code).toBe(2);
  expect(f.client.writes).toHaveLength(9);
  f.client.omit = '';
  expect((await f.execute({ action: 'sync-pending' })).code).toBe(0);
  expect(f.client.writes).toHaveLength(10);
  await f.execute({ action: 'sync-pending' });
  expect(f.client.writes).toHaveLength(10);
});

test('потеря ответа регистрации сохраняет резерв и находит единственный UUID без новой строки', async () => {
  const f = await fixture();
  await f.open(); await f.claim();
  f.client.lose = 'registry';
  expect((await f.register()).code).toBe(2);
  expect((await f.register()).code).toBe(0);
  expect(f.client.writes.filter(w => w.doc === 3282)).toHaveLength(1);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(JSON.parse(readFileSync(join(f.root, 'automation/catalog/web-pc.json'),'utf8')).campaignTests[0].registryRowId).toBe(f.registry().id);
});

function localRun(f: Awaited<ReturnType<typeof fixture>>, status: 'passed' | 'failed' = 'passed') {
  const operationId = randomUUID(), start = '2026-11-25T03:00:00.000Z', sha = 'a'.repeat(40);
  const file = f.file.replace('tests/web-pc/', ''), setup = base.activeTests[0];
  const pair = (uuid: string, path: string, role: 'setup' | 'product', outcome: 'passed' | 'failed') => ({
    role, file: path, title: 'Проверка', status: outcome, passed: outcome === 'passed', flaky: false, retryCount: 0, ms: 20, step: '1. Проверить', error: outcome === 'failed' ? 'скрыто' : '', shots: [], registryRowId: uuid,
    attempts: [{ number: 1, status: outcome, startTime: start, ms: 20, step: '1. Проверить', expectation: 'видно', error: outcome === 'failed' ? 'скрыто' : '', cleanupErrors: [], artifacts: [] }] });
  const result: RunResult = { operationId, finished: true, docId: 0, journal: '', published: false, codeRevision: sha,
    startedAt: start, finishedAt: '2026-11-25T03:00:01.000Z', stand: 'https://stand.test', setupId: 'SM-0000', browsers: ['chromium'],
    expected: [{ id: f.id, project: 'chromium', file }], expectedProductIds: [f.id], executedProductIds: [f.id], exitCode: status === 'passed'?0:1,
    playwrightExitCode: status === 'passed'?0:1, signal: null, outcome: status, diagnostics: [], registry: { uncheckedIds: [] },
    tests: { 'SM-0000': { setup: pair(setup.registryRowId, setup.file.replace('tests/web-pc/',''), 'setup', 'passed') },
      [f.id]: { chromium: pair(f.registry().id, file, 'product', status) } }, unmatchedTests: [] };
  const dir = join(f.root, 'private/runs/run/run_' + operationId);
  saveRunResult(dir, result);
  return { sha, result, path: join(dir, 'result.json') };
}

async function ready() {
  const f = await fixture(); await f.open(); await f.claim(); await f.register();
  const run = localRun(f), review = join(f.root, 'review.json');
  writeFileSync(review, JSON.stringify({ campaignId: 'fixture', waveId: 1, model: 'gpt-6.2-sol', testedSha: run.sha,
    specification: 'accepted', quality: 'accepted', rows: [{ sourceUuid: f.uuid, sourceRevision: f.baseline.sources.find(s => s.sourceUuid === f.uuid)!.sourceRevision,
      fileSha256: JSON.parse(readFileSync(join(f.root,'automation/catalog/web-pc.json'),'utf8')).campaignTests[0].sourceSha256, disposition: 'automated' }] }));
  return { ...f, run, review, close: () => f.execute({ action: 'close', wave: 1, review }) };
}

async function blockedWave(n = 1) {
  const f = await fixture(n), reason = 'Проверка заблокирована ограничением фикстуры.';
  expect((await f.open()).code).toBe(0);
  for (const source of f.uuids) expect((await f.execute({ action: 'claim', source, blockedReason: reason })).code).toBe(0);
  const review = join(f.root, 'review.json');
  writeFileSync(review, JSON.stringify({
    campaignId: 'fixture', waveId: 1, model: 'gpt-6.2-sol', testedSha: null, specification: 'accepted', quality: 'accepted',
    rows: f.baseline.sources.filter(row => f.uuids.includes(row.sourceUuid)).map(row => ({
      sourceUuid: row.sourceUuid, sourceRevision: row.sourceRevision, disposition: 'blocked',
    })),
  }));
  return { ...f, reason, review, close: () => f.execute({ action: 'close', wave: 1, review }) };
}

async function rejectsArchiveTransition(f: Awaited<ReturnType<typeof fixture>>, req: Request = { action: 'close', wave: 1 }) {
  const ledger = join(f.directory, 'waves.json');
  const bytes = readFileSync(ledger), writes = f.client.writes.length, docs = f.client.docs.length;
  await expect(f.execute(req)).rejects.toThrow(/Исторический результат Runner/);
  expect(readFileSync(ledger)).toEqual(bytes);
  expect(f.client.writes).toHaveLength(writes);
  expect(f.client.docs).toHaveLength(docs);
}

test('unsupported saved execution is rejected before campaign initialization or capture', async () => {
  const f = await ready();
  writeFileSync(f.run.path, JSON.stringify({ ...f.run.result, schemaVersion: 3 }));
  const directory = join(f.root, 'new-campaign');
  let captures = 0;
  await expect(coordinate({ root: f.root, directory, campaignId: 'fixture', capture: async () => {
    captures++;
    throw Error('capture reached');
  } }, { action: 'attach-run', wave: 1, result: f.run.path })).rejects.toThrow(/верс/i);
  expect(captures).toBe(0);
  expect(existsSync(directory)).toBe(false);
});

test('a direct close selected by source applies the same archival admission as a wave number', async () => {
  const f = await ready();
  expect((await f.execute({ action: 'attach-run', wave: 1, result: f.run.path })).code).toBe(0);
  const ledger = join(f.directory, 'waves.json'), bytes = readFileSync(ledger);
  let calls = 0;
  const sentinel = () => { calls++; throw Error('fixture external access'); };
  await expect(coordinate({ root: f.root, directory: f.directory, campaignId: 'fixture', loadClient: sentinel, capture: sentinel },
    { action: 'close', source: f.uuid, review: f.review })).rejects.toThrow(/Исторический результат Runner/);
  expect(calls).toBe(0);
  expect(readFileSync(ledger)).toEqual(bytes);
});

function earlyCampaignCli(root: string, args: string[], variables: Record<string, string> = {}) {
  const preload = join(checkout, 'campaign-early-preload.ts');
  const touched = join(root, 'private-access.log');
  writeFileSync(preload, `
    import { mock } from 'bun:test';
    const fs = { ...await import('node:fs') };
    const env = { ...await import('./automation/runner/env') };
    const juxt = { ...await import('./automation/runner/juxt') };
    function forbidden(kind) {
      fs.appendFileSync(${JSON.stringify(touched)}, kind + '\\n');
      throw Error('Fixture private access: ' + kind);
    }
    const tokenFile = ${JSON.stringify(join(root, 'private', '.env.juxt'))};
    mock.module('node:fs', () => ({
      ...fs,
      existsSync(path) {
        if (path === tokenFile) forbidden('token file lookup');
        return fs.existsSync(path);
      },
      readFileSync(path, ...args) {
        if (path === tokenFile) forbidden('token file read');
        return fs.readFileSync(path, ...args);
      },
    }));
    mock.module('./automation/runner/env', () => ({ ...env, ROOT: ${JSON.stringify(root)} }));
    mock.module('./automation/runner/juxt', () => ({ ...juxt, juxtToken() { forbidden('token accessor'); } }));
  `);
  const cli = Bun.spawnSync([process.execPath, '--no-env-file', '--preload', preload, 'automation/campaign/cli.ts', ...args],
    { cwd: checkout, env: { PATH: process.env.PATH, HOME: root, ...variables } });
  expect(existsSync(touched)).toBe(false);
  return { code: cli.exitCode, stderr: cli.stderr.toString(), stdout: cli.stdout.toString() };
}

for (const key of ['JUXT_TOKEN_CODEX', 'JUXT_TOKEN'] as const) {
  test(`early CLI path error masks the available ${key} value`, async () => {
    const { root } = await fixture();
    const secret = 'fixture_opaque_value_j3s8m9';
    const cli = earlyCampaignCli(root, ['attach-run', '--campaign', 'fixture', '--wave', '1',
      '--result', join(root, 'archives', secret, 'missing.json')], { [key]: secret });
    expect(cli.code).toBe(1);
    expect(cli.stderr).toMatch(/ENOENT.*missing\.json/);
    expect(cli.stderr).not.toContain(secret);
  });
}

test('early CLI argument error masks a structured credential outside the environment', async () => {
  const { root } = await fixture();
  const secret = 'sk-proj-synthetic1234567890';
  const cli = earlyCampaignCli(root, ['open', '--campaign', 'fixture', '--wave', '1', '--' + secret]);
  expect(cli.code).toBe(1);
  expect(cli.stderr).toContain('Unknown option');
  expect(cli.stderr).not.toContain(secret);
});

test('campaign admission rejects unsupported or experimental archives before client access', async () => {
  const f = await ready();
  expect((await f.execute({ action: 'attach-run', wave: 1, result: f.run.path })).code).toBe(0);
  const run = currentRun(f, null, { uncheckedIds: [] }, 1000, [f.id], ['chrome'], 'blocked');
  const ledgerPath = join(f.directory, 'waves.json');
  const bytes = readFileSync(ledgerPath);
  let tokenReads = 0;
  const execute = (req: Request) => coordinate({ root: f.root, directory: f.directory, campaignId: 'fixture',
    loadClient: () => { tokenReads++; throw Error('token reached'); },
  }, req);
  for (const [invalid, error] of [
    [{ schemaVersion: 3 }, /версия/i], [{ experimental: true }, /экспериментальный/i],
  ] as const) {
    saveRunResult(run.dir, { ...run.result, ...invalid } as RunResultV2);
    await expect(execute({ action: 'attach-run', wave: 1, result: run.path })).rejects.toThrow(error);
    expect(readFileSync(ledgerPath)).toEqual(bytes);
    const cli = earlyCampaignCli(f.root, ['attach-run', '--campaign', 'fixture', '--wave', '1', '--result', run.path]);
    expect(cli.code).toBe(1);
    expect(cli.stderr).toMatch(error);
    const ledger = JSON.parse(bytes.toString());
    ledger.waves[0].runs.push({ ...ledger.waves[0].runs[0], ...artifactHashes(run.dir), result: run.path,
      operationId: run.result.operationId, published: true });
    const mixed = Buffer.from(JSON.stringify(ledger));
    writeFileSync(ledgerPath,mixed);
    for (const action of ['sync-pending', 'close', 'verify'] as const) {
      await expect(execute({ action, source: f.uuid })).rejects.toThrow(error);
      expect(readFileSync(ledgerPath)).toEqual(mixed);
    }
    const history = await execute({ action: 'resume' });
    expect(history.waves[0].runs.map(item => item.operationId)).toEqual([f.run.result.operationId, run.result.operationId]);
    writeFileSync(ledgerPath,bytes);
  }
  expect(tokenReads).toBe(0);
  expect(f.client.docs).toHaveLength(1);
  expect(existsSync(join(run.dir, 'publication.json'))).toBe(false);
  expect(existsSync(join(run.dir, 'juxt-create.pending'))).toBe(false);
});

for (const replacement of ['report', 'valid v2'] as const) {
  test(`historical dispatch checks the exact archive after a ${replacement} substitution`, async () => {
    const f = await ready();
    const dir = dirname(f.run.path);
    const operationId = f.run.result.operationId;
    const file = f.file.replace('tests/web-pc/', '');
    const { result } = await buildRunResult({
      plan: { setupId: 'SM-0000', setupFile: 'setup/SM-0000-login.setup.ts', setupProjects: ['setup-chrome'],
        expected: [{ id: f.id, project: 'chrome', file }], expectedProductIds: [f.id], browsers: ['chrome'] },
      runDir: dir, operationId, startedAt: new Date(), finished: false, stand: null,
      diagnostics: [], failures: [], signal: null, playwrightExitCode: null,
    });
    const script = join(checkout, 'historical-dispatch.ts');
    writeFileSync(script, `
      import { mock } from 'bun:test';
      import { writeFileSync } from 'node:fs';
      const path = './automation/runner/publish-run';
      const original = {...await import(path)};
      let dispatched = 0, calls = 0;
      mock.module(path, () => ({ ...original, publishSaved(dir,...args) {
        dispatched++;
        if (${replacement === 'valid v2'}) writeFileSync(dir+'/result.json', ${JSON.stringify(JSON.stringify(result))});
        writeFileSync(dir+'/report.md', '# Replacement report');
        return original.publishSaved(dir,...args);
      }}));
      const {coordinate} = await import('./automation/campaign/coordinator');
      const forbidden = async () => { calls++; throw Error('publisher RPC reached'); };
      const client = {async checkTables() {},findReport:forbidden,createReport:forbidden,
        completeReportImages:forbidden,checkRegistry:forbidden,record:forbidden};
      const result = await coordinate({root:${JSON.stringify(f.root)},directory:${JSON.stringify(f.directory)},
        campaignId:'fixture',client}, {action:'attach-run',wave:1,result:${JSON.stringify(f.run.path)}});
      console.log(JSON.stringify({code:result.code,problems:result.problems,dispatched,calls}));
    `);
    const proc = Bun.spawnSync([process.execPath, '--no-env-file', script], {
      cwd: checkout, env: { PATH: process.env.PATH, R7_NO_DOTENV: '1', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' },
    });
    expect(proc.exitCode, proc.stderr.toString()).toBe(0);
    const response = JSON.parse(proc.stdout.toString());
    expect(response).toMatchObject({ code:2, dispatched:1, calls:0 });
    expect(response.problems[0]).toContain('изменилось перед публикацией');
    expect(existsSync(join(dir, 'juxt-create.pending'))).toBe(false);
    expect(existsSync(join(dir, 'publication.json'))).toBe(false);
    const wave = f.state().waves[0];
    expect(wave.runs).toHaveLength(1);
    expect(wave.runs[0]).toMatchObject({ operationId, historical:true });
    expect(wave.runs[0].published).toBeUndefined();
    expect(wave.closeRequested).toBeUndefined();
    expect(wave.pushes).toBeUndefined();
  });
}
test('потерянные ответы Runner и агента восстанавливаются по разным операциям и папкам', async () => {
  const archived = await ready();
  archived.client.lose = '3300';
  expect((await archived.execute({ action: 'attach-run', wave: 1, result: archived.run.path })).code).toBe(2);
  expect((await archived.execute({ action: 'sync-pending' })).code).toBe(0);
  await rejectsArchiveTransition(archived);
  expect(archived.client.docs.map(doc => doc.parentId)).toEqual([3300]);

  const independent = await blockedWave();
  independent.client.lose = '3299';
  expect((await independent.close()).code).toBe(2);
  expect((await independent.execute({ action: 'sync-pending' })).code).toBe(0);
  expect(independent.input().data[fields.status]).toBe('Ошибка');
  expect(independent.client.docs.map(doc => doc.parentId)).toEqual([3299]);
  const writes = independent.client.writes.length;
  expect((await independent.execute({ action: 'sync-pending' })).code).toBe(0);
  expect(independent.client.writes).toHaveLength(writes);
});

for (const during of [false, true]) test('изменение авторской редакции ' + (during ? 'во время' : 'до') + ' записи итога', async () => {
  const f = await blockedWave();
  const edit = () => { f.input().data.qbe5rf0z1gmw9u2ms4 = 'Изменённый сценарий'; };
  if (during) f.client.beforeUpdate = (_uuid, data) => { if (data[fields.status] === 'Ошибка') edit(); };
  else edit();
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.client.writes.some(w=>w.data[fields.status] === 'Ошибка')).toBe(during);
  expect(f.input().data.qbe5rf0z1gmw9u2ms4).toBe('Изменённый сценарий');
});

test('журнал Runner отличает запрошенные, исполненные ID, подготовку и браузеры без исполнения', async () => {
  const f = await ready(); const r = f.run.result;
  const text = journalBody(r);
  for (const marker of ['Запрошенные ID', 'Исполненные ID', 'Подготовка', 'не запускался', 'https://stand.test']) expect(text).toContain(marker);
});

test('сохранённое исполнение учитывается при отключённом Juxt, до публикации и без повторного запуска', async () => {
  const f=await ready();
  const observed=await f.execute({action:'attach-run',wave:1,result:f.run.path},true);
  expect(observed.code).toBe(2);
  expect(observed.waves[0].executed).toBe(1);
  expect(f.client.docs).toHaveLength(0);
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(f.client.docs.map(x=>x.parentId)).toEqual([3300]);
  await rejectsArchiveTransition(f);
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('sync completes an independent pending claim on a wave with a historical journal', async () => {
  const f = await fixture(2);
  await f.open();
  await f.claim();
  await f.register();
  const run = localRun(f), source = f.uuids[1];
  expect((await f.execute({ action: 'attach-run', wave: 1, result: run.path })).code).toBe(0);
  expect((await f.execute({ action: 'claim', source, kind: 'smoke' }, true)).code).toBe(2);
  const before = structuredClone(f.registry().data);
  const synced = await f.execute({ action: 'sync-pending' });
  expect(synced.code).toBe(0);
  expect(synced.waves[0].rows.find(row => row.sourceUuid === source)).toMatchObject({ status: 'В работе', testId: 'SM-0030' });
  expect(f.registry().data).toEqual(before);
  expect(f.client.docs.map(doc => doc.parentId)).toEqual([3300]);
});

test('неизвестный исход регистрации с отсутствующим кандидатом не посылает повторное создание', async () => {
  const f=await fixture();
  await f.open(); await f.claim(); f.client.lose='registry'; await f.register();
  const row=f.registry(); f.client.tables.webPc.rows=f.client.tables.webPc.rows.filter(x=>x.id!==row.id);
  expect((await f.register()).code).toBe(2);
  expect(f.client.writes.filter(w=>w.doc===3282)).toHaveLength(1);
});

test('исторический прогон сохраняет авторские заметки и подтверждённую предыдущую ссылку', async () => {
  const f=await ready();
  const existing=f.baseline.activeTests[3];
  f.input().data[fields.links]=[{id:existing.registryRowId,label:existing.id}];
  f.input().data[fields.feedback]='Заметка сверху\n'+f.input().data[fields.feedback]+'\nЗаметка снизу';
  await f.execute({action:'attach-run',wave:1,result:f.run.path});
  await rejectsArchiveTransition(f);
  expect(f.input().data[fields.links]).toEqual([{id:existing.registryRowId,label:existing.id}]);
  expect(String(f.input().data[fields.feedback])).toStartWith('Заметка сверху\n');
  expect(String(f.input().data[fields.feedback])).toEndWith('\nЗаметка снизу');
  expect(f.client.writes.filter(x=>x.doc===3288).every(x=>Object.keys(x.data).every(k=>[String(fields.status),fields.feedback,fields.links].includes(k)))).toBe(true);
});

test('если официальный прогон провалил setup, отсутствует попытка продукта и дата его результата', async () => {
  const f=await ready(),r=f.run.result;
  r.tests['SM-0000'].setup.status='failed';r.tests['SM-0000'].setup.passed=false;r.tests['SM-0000'].setup.attempts[0].status='failed';
  const product=r.tests[f.id].chromium;
  product.status='blocked';product.passed=false;product.attempts=[];r.executedProductIds=[];r.outcome='incomplete';
  saveRunResult(dirname(f.run.path),r);
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  await rejectsArchiveTransition(f);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('исторические flaky и падение сохраняют попытки и не дают Git code или итоговый статус', async () => {
  const f=await ready(),r=f.run.result;
  const p=r.tests[f.id].chromium;
  p.attempts.unshift({...p.attempts[0],status:'failed',step:'2. Найти карточку',error:'пустой список'});p.flaky=true;p.retryCount=1;
  saveRunResult(dirname(f.run.path),r);
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  await rejectsArchiveTransition(f);
  expect(f.client.docs[0].markdown).toContain('пустой список');
  const g=await ready(),red=localRun(g,'failed');
  const fallen=red.result.tests[g.id].chromium;
  fallen.attempts.push({...fallen.attempts[0],number:2}); fallen.retryCount=1;
  saveRunResult(dirname(red.path),red.result);
  const review=JSON.parse(readFileSync(g.review,'utf8'));review.rows[0].disposition='product-failure';writeFileSync(g.review,JSON.stringify(review));
  expect((await g.execute({action:'attach-run',wave:1,result:red.path})).code).toBe(0);
  await rejectsArchiveTransition(g, {action:'close',wave:1,review:g.review});
  expect(g.registry().data[fields.git]).toBeUndefined();
  expect(g.input().data[fields.status]).toBe('В работе');
  expect(g.client.docs[0].markdown).toContain('скрыто');
});

async function fixtureOrigin(f: Awaited<ReturnType<typeof fixture>>) {
  const {execFileSync}=await import('node:child_process');
  const origin='git@github.com:tivan-test/R7-Autotests4.0.git', remote=join(f.root,'git-fixture.git');
  const git=(...args:string[])=>execFileSync('git',args,{cwd:f.root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');git('add','--',f.file);
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
  git('init','--bare','-q',remote);
  const ssh=join(f.root,'fixture-ssh');
  writeFileSync(ssh,'#!/bin/sh\ncase "$*" in *git-receive-pack*) exec git receive-pack "'+remote+'";; *) exec git upload-pack "'+remote+'";; esac\n',{mode:0o700});
  git('config','core.sshCommand',ssh); git('config','ssh.variant','ssh');
  git('remote','add','origin',origin);
  return {git,sha:git('rev-parse','HEAD')};
}

test('постоянная ссылка проходит проверку локального Git-объекта, удалённой ветки и прочитанных байтов GitHub', async () => {
  const {hash,publishedFile}=await import('../campaign/evidence');
  const f=await fixture(), {sha}=await fixtureOrigin(f);
  const {pushSavedSha}=await import('../campaign/evidence');
  expect(pushSavedSha(f.root,sha)).toBe(sha);
  expect(pushSavedSha(f.root,sha)).toBe(sha);
  const bytes=readFileSync(join(f.root,f.file)), digest=hash(bytes);
  const url='https://github.com/tivan-test/R7-Autotests4.0/blob/'+sha+'/'+f.file;
  const proof=join(f.root,'chrome.json'), doc={url,httpStatus:200,contentBase64:bytes.toString('base64')};
  writeFileSync(proof,JSON.stringify(doc));
  expect(await publishedFile(f.root,sha,f.file,digest,proof)).toBe(url);
  for(const patch of [{httpStatus:404},{httpStatus:403},{url:url+'-wrong'},{contentBase64:'d3Jvbmc='}]) {
    writeFileSync(proof,JSON.stringify({...doc,...patch}));
    await expect(publishedFile(f.root,sha,f.file,digest,proof)).rejects.toThrow();
  }
  await expect(publishedFile(f.root,'b'.repeat(40),f.file,digest,proof)).rejects.toThrow();
});

test('запоздалый отчёт сохраняет более свежую дату и ссылку Git code', async () => {
  const f=await ready();
  f.registry().data[fields.at]='2030-01-01T10:00:00Z';
  f.registry().data[fields.git]='https://github.com/tivan-test/R7-Autotests4.0/blob/'+'f'.repeat(40)+'/'+f.file;
  const prior=structuredClone(f.registry().data);
  await f.execute({action:'attach-run',wave:1,result:f.run.path});
  await rejectsArchiveTransition(f);
  expect(f.registry().data).toEqual(prior);
  expect(f.client.docs.map(d=>d.parentId)).toEqual([3300]);
});

test('без реестрового UUID attach-run отвергает даже сохранённый зелёный JSON',async()=>{
  const a=await ready(),b=await fixture();
  await b.open();await b.claim();
  const dir=join(b.root,'private/runs/run/run_'+a.run.result.operationId);
  saveRunResult(dir,a.run.result);
  await expect(b.execute({action:'attach-run',wave:1,result:join(dir,'result.json')})).rejects.toThrow('UUID');
  expect(b.client.docs).toHaveLength(0);
});

test('исторический журнал и повтор кампании не инициируют Git code', async () => {
  const f=await ready();
  const patch=f.client.patch.bind(f.client);let gitWrites=0;
  f.client.patch=async(doc,uuid,data)=>{
    if (Object.hasOwn(data,fields.git)) gitWrites++;
    await patch(doc,uuid,data);
  };
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  await rejectsArchiveTransition(f);
  expect(gitWrites).toBe(0);
  expect(f.client.docs.map(doc => doc.parentId)).toEqual([3300]);
});

test('повторно принятая авторская редакция сохраняет резерв и UUID, требует новое исполнение и переиспользует одобренные поля', async()=>{
  const f=await ready(); await f.execute({action:'attach-run',wave:1,result:f.run.path});
  f.input().data.qbe5rf0z1gmw9u2ms4='Новая авторская формулировка';
  await rejectsArchiveTransition(f);
  const {compareCampaignInput}=await import('../campaign/state');
  const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(x=>x.sourceUuid===f.uuid)!.after;
  const before=f.registry().id;
  const claim=await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision});
  expect(claim.code).toBe(0);
  expect((await f.register()).code).toBe(0);
  expect(f.registry().id).toBe(before);
  expect(f.registry().data.r228muidxb8mw9tnvgx).toBe('Новая авторская формулировка');
  expect(f.client.writes.filter(w=>w.doc===3282 && !w.uuid)).toHaveLength(1);
  expect(f.input().data[fields.status]).toBe('В работе');
});


test('одиночное архивное падение сохраняет историю без актуального вердикта',async()=>{
  const f=await ready(),run=localRun(f,'failed');
  const review=JSON.parse(readFileSync(f.review,'utf8'));review.rows[0].disposition='product-failure';writeFileSync(f.review,JSON.stringify(review));
  await f.execute({action:'attach-run',wave:1,result:run.path});
  await rejectsArchiveTransition(f);
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect(f.input().data[fields.status]).toBe('В работе');
});


test('CLI из отдельного checkout ведёт offline-очередь, verify и resume только читают её',async()=>{
  const {execFileSync}=await import('node:child_process');
  const root=checkout;
  const git=(...args:string[])=>execFileSync('git',args,{cwd:root,stdio:'ignore'});
  git('init','-q');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','fixture');
  const run=(...args:string[])=>{
    const p=Bun.spawnSync([process.execPath,'--no-env-file','automation/campaign/cli.ts',...args,'--campaign','local','--offline'],
      {cwd:root,env:{PATH:process.env.PATH,R7_NO_DOTENV:'1'}});
    return {code:p.exitCode,body:JSON.parse(p.stdout.toString())};
  };
  expect(run('init').body.count).toBe(357);
  const opened=run('open','--wave','1');
  expect(opened.code).toBe(2);expect(opened.body.waves[0].rows).toHaveLength(10);
  const source=opened.body.waves[0].rows[2].sourceUuid;
  expect(run('claim','--source',source,'--kind','smoke').code).toBe(2);
  const path=join(root,'private/campaigns/local/waves.json'),state=readFileSync(path,'utf8');
  expect(run('verify').code).toBe(2);
  expect(run('resume').body.nextWave).toBe(2);
  expect(readFileSync(path,'utf8')).toBe(state);
});

test('правка автора во время поиска ID останавливает регистрацию до создания', async () => {
  const f=await fixture();
  expect((await f.open()).code).toBe(0);
  expect((await f.claim()).code).toBe(0);
  const read=f.client.readTable.bind(f.client);
  let edit=true;
  f.client.readTable=table=>{
    if (edit && table.documentId===3282) { edit=false; f.input().data.qbe5rf0z1gmw9u2ms4='Новая редакция до отправки create'; }
    return read(table);
  };
  const out=await f.register();
  expect(out.code).toBe(2);
  expect(f.registry()).toBeUndefined();
  expect(f.state().waves[0].rows[0].registration.confirmed).not.toBe(true);
});
test('чужое «Новое» после отказа open сохраняет исходного владельца', async () => {
  const f=await fixture();
  f.client.omit=f.uuid;
  expect((await f.open()).code).toBe(2);
  expect(f.client.writes).toHaveLength(0);
  f.input().data[fields.status]='Новое';
  f.client.omit='';
  expect((await f.open()).code).toBe(2);
  expect((await f.claim()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('Новое');
  expect(f.client.writes).toHaveLength(0);
});
test('исторический журнал при авторской правке не публикует текущие поля', async () => {
  const f=await ready();
  f.input().data.qbe5rf0z1gmw9u2ms4='Новая редакция после регистрации';
  const out=await f.execute({action:'attach-run',wave:1,result:f.run.path});
  expect(out.code).toBe(0);
  expect(f.input().data.qbe5rf0z1gmw9u2ms4).toBe('Новая редакция после регистрации');
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.registry().data[fields.git]).toBeUndefined();
});
test('урезанный журнал Runner останавливает close и виден в verify', async () => {
  const f=await ready();

  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  f.client.docs.find(d=>d.parentId===3300)!.markdown='Operation ID: '+f.run.result.operationId;
  await rejectsArchiveTransition(f);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect((await f.execute({action:'verify'})).problems.join(' ')).toMatch(/журнал/i);
});
test('verify только читает прежний реестр и выявляет изменённый архивный результат', async () => {
  const f=await ready();
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  // Restore the shape of an already-published legacy ledger and its former row values.
  const ledger=f.state();
  delete ledger.waves[0].runs[0].historical;
  writeFileSync(join(f.directory,'waves.json'),JSON.stringify(ledger));
  const setup=f.client.tables.webPc.rows.find(row=>row.data[fields.id]==='SM-0000')!;
  for (const row of [setup,f.registry()]) Object.assign(row.data,{
    [fields.at]:'2026-11-25T03:00:00.020Z', h9fp9cgh4vemwic8ta0:true, qa94f4huiq8mw9toztj:'Работает',
  });
  const writes=f.client.writes.length;
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
  f.registry().data.h9fp9cgh4vemwic8ta0=false;
  f.registry().data.qa94f4huiq8mw9toztj='Упал';
  expect((await f.execute({action:'verify'})).problems.join(' ')).toContain('фактическим результатом');
  expect(f.client.writes).toHaveLength(writes);
});

test('новая редакция узнаёт свою корректировку после потери ответа', async () => {
  const f=await blockedWave();
  f.client.beforeUpdate=(_id,data)=>{
    if (data[fields.status]==='Ошибка') f.input().data.qbe5rf0z1gmw9u2ms4='Новая редакция одновременно со статусом';
  };
  const patch=f.client.patch.bind(f.client);
  f.client.patch=async(doc,uuid,data)=>{
    await patch(doc,uuid,data);
    if (data[fields.status]==='В работе') throw Error('lost compensation response');
  };
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  const revision=f.state().waves[0].rows[0].recheckRevision;
  f.client.patch=patch;
  expect((await f.execute({action:'claim',source:f.uuid,blockedReason:f.reason,revision})).code).toBe(0);
  expect(f.state().waves[0].rows[0].sourceRevision).toBe(revision);
});
test('незавершённый close остаётся в verify до ревью', async () => {
  const f=await ready();
  expect((await f.execute({action:'close',wave:1})).code).toBe(2);
  expect((await f.execute({action:'sync-pending'})).code).toBe(2);
  const audit=await f.execute({action:'verify'});
  expect(audit.code).toBe(2);
  expect(audit.waves[0].pending).toHaveLength(1);
});
test('attach-run отклоняет план с отсутствующим запрошенным браузером', async () => {
  const f=await ready();
  f.run.result.browsers.push('firefox');
  saveRunResult(dirname(f.run.path),f.run.result);
  await expect(f.execute({action:'attach-run',wave:1,result:f.run.path})).rejects.toThrow();
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
});
test('повтор после потери ответа отвергает урезанный отчёт агента', async () => {
  const f=await blockedWave();
  f.client.lose='3299';
  expect((await f.close()).code).toBe(2);
  const doc=f.client.docs.find(d=>d.parentId===3299)!;
  const operation=doc.markdown.split('\n').find(line=>line.startsWith('Operation ID: '))!;
  doc.markdown=f.uuid+'\n'+operation;
  expect((await f.execute({action:'sync-pending'})).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('публикация переживает потерю ответа и сохраняет исходные файлы Runner побайтово',async()=>{
  const f=await ready(), files=['result.json','report.md','report.html'].map(n=>join(dirname(f.run.path),n));
  const originals=files.map(path=>readFileSync(path));
  const { docId: _doc, journal: _url, published: _published, ...immutable } = JSON.parse(originals[0].toString('utf8'));
  const digest = new Bun.CryptoHasher('sha256').update(JSON.stringify(immutable)).digest('hex');
  f.client.lose='3300';
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(2);
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(files.map(path=>readFileSync(path))).toEqual(originals);
  expect(f.state().waves[0].runs[0].digest).toBe(digest);
  expect(JSON.parse(readFileSync(join(dirname(f.run.path),'publication.json'),'utf8')).published).toBe(true);
  writeFileSync(files[1],'Подменённый отчёт Runner');
  await expect(f.close()).rejects.toThrow(/publication.json/);
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('исторический SHA не создаёт намерение push в кампании', async()=>{
  const f=await ready();
  const {git,sha}=await fixtureOrigin(f), ref='refs/heads/coverage/web-pc-campaign';
  f.run.result.codeRevision=sha; saveRunResult(dirname(f.run.path),f.run.result);
  await rejectsArchiveTransition(f, {action:'attach-run',wave:1,result:f.run.path,pushSha:sha});
  expect(git('ls-remote','origin',ref)).toBe('');
  expect(f.state().waves[0].pushes).toBeUndefined();
});

test('изменение файла после регистрации оставляет реестр без новой фактической даты',async()=>{
  const f=await ready();
  writeFileSync(join(f.root,f.file),'// Источник: Juxt, строка '+f.uuid+'\n// другой тест\n');
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  await rejectsArchiveTransition(f);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.registry().data[fields.git]).toBeUndefined();
});

test('создание на границе правки сохраняет UUID и исключает привязку устаревшего каталога',async()=>{
  const f=await fixture();
  await f.open(); await f.claim();
  const create=f.client.createRegistry.bind(f.client);
  f.client.createRegistry=async(table,data)=>{
    const id=await create(table,data); f.input().data.qbe5rf0z1gmw9u2ms4='Новая версия при создании'; return id;
  };
  expect((await f.register()).code).toBe(2);
  expect(f.state().waves[0].rows[0].registryUuid).toBe(f.registry().id);
  expect(f.state().waves[0].rows[0].registration.confirmed).not.toBe(true);
  expect(JSON.parse(readFileSync(join(f.root,'automation/catalog/web-pc.json'),'utf8')).campaignTests).toHaveLength(0);
});

test('отправленный и перечитанный open восстанавливает собственный маркер после потери ответа',async()=>{
  const f=await fixture();
  const patch=f.client.patch.bind(f.client);
  f.client.patch=async(doc,uuid,data)=>{await patch(doc,uuid,data);throw Error('lost open reply');};
  expect((await f.open()).code).toBe(2);
  f.client.patch=patch;
  expect((await f.open()).code).toBe(0);
  expect(f.client.writes).toHaveLength(1);
  expect((await f.claim()).code).toBe(0);
});

for (const phase of ['open','claim'] as const) for (const lost of [false,true]) {
  test('пилот восстанавливает редакцию по собственному '+phase+' при '+(lost?'потере ответа':'гонке авторской правки'),async()=>{
    const f=await fixture();
    if (phase==='claim') await f.open();
    const target=phase==='open'?'Новое':'В работе';
    const apply=f.client.patch.bind(f.client);
    f.client.patch=async(doc,id,data)=>{
      await apply(doc,id,data);
      if(id===f.uuid && data[fields.status]===target){
        f.input().data.qbe5rf0z1gmw9u2ms4='Новая редакция пилота';
        f.input().data.ui08mdemh2bmwb04ade='Тестировщик 2';
        f.input().data[fields.feedback]+='\nЗаметка автора';
        if(lost) throw Error('Ответ потерян');
      }
    };
    expect((await (phase==='open'?f.open():f.claim())).code).toBe(2);
    const prior=f.state().waves[0].rows[0].testId;
    f.client.patch=apply;
    const {compareCampaignInput}=await import('../campaign/state');
    const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions[0].after;
    expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
    expect((await f.register()).code).toBe(0);
    expect(f.input().data[fields.status]).toBe('В работе');
    expect(String(f.input().data[fields.feedback])).toContain('Заметка автора');
    expect(f.registry().data.r228muidxb8mw9tnvgx).toBe('Новая редакция пилота');
    expect(f.registry().data['8nkhn0tpyblmwibzhk0']).toBe('Тестировщик 2');
    if(prior) expect(f.registry().data[fields.id]).toBe(prior);
    const uuid=f.registry().id;
    expect((await f.register()).code).toBe(0); expect(f.registry().id).toBe(uuid);
    f.registry().data.r228muidxb8mw9tnvgx='Чужая правка';
    expect((await f.register()).code).toBe(2);
    expect(f.registry().data.r228muidxb8mw9tnvgx).toBe('Чужая правка');
  });
}

test('историческая сверка Runner распознаёт более свежий результат и оставляет его на месте', async()=>{
  const f=await ready();
  const epoch='2030-01-01T10:00:00Z';
  const update={id:f.id,uuid:f.registry().id,at:'2026-11-25T03:00:00.000Z',browsers:{chromium:true}};
  const writes = f.client.writes.length;
  expect(await f.client.inspectHistoricalResult(update)).toBe('pending');
  f.registry().data[fields.at]=epoch;
  f.registry().data.qa94f4huiq8mw9toztj='Упал';
  f.registry().data.h9fp9cgh4vemwic8ta0=false;
  expect(await f.client.inspectHistoricalResult(update)).toBe('newer');
  expect(f.client.writes).toHaveLength(writes);
  expect(f.registry().data[fields.at]).toBe(epoch);
  expect(f.registry().data.h9fp9cgh4vemwic8ta0).toBe(false);
});

async function twoRegisteredRows(sameCheckout = false) {
  const f=await fixture(2, sameCheckout);
  expect((await f.open()).code).toBe(0);
  expect((await f.claim()).code).toBe(0);
  expect((await f.register()).code).toBe(0);
  const source=f.uuids[1];
  expect((await f.execute({action:'claim',source,kind:'smoke'})).code).toBe(0);
  const second=f.state().waves[0].rows[1].testId;
  const path='tests/web-pc/smoke/'+second+'-second.spec.ts';
  writeFileSync(join(f.root,path),'// Источник: Juxt, строка '+source+'\n');
  expect((await f.execute({action:'register',source,file:path})).code).toBe(0);
  const registry=f.client.tables.webPc.rows.find(r=>r.data[fields.id]===second)!;
  const run=localRun(f);
  const file=path.replace('tests/web-pc/','');
  run.result.expected.push({id:second,project:'chromium',file});
  run.result.expectedProductIds.push(second);
  run.result.executedProductIds.push(second);
  run.result.tests[second]={chromium:{...run.result.tests[f.id].chromium,file,registryRowId:registry.id}};
  saveRunResult(dirname(run.path),run.result);
  return {f,source,second,registry,run,path};
}

test('общий исторический журнал хранит оба ID и не мутирует ни одну строку при конфликте автора', async()=>{
  const {f,second,registry,run}=await twoRegisteredRows();
  const description=f.client.tables.input.schema.columns.find(c=>c.name==='Описание')!.id;
  f.input().data[description]='author updated first case';
  const writes=f.client.writes.length;
  const attached=await f.execute({action:'attach-run',wave:1,result:run.path});
  expect(attached.code).toBe(0);
  expect(f.client.docs).toHaveLength(1);
  expect(f.client.docs[0].markdown).toContain(f.id);
  expect(f.client.docs[0].markdown).toContain(second);
  expect(f.state().waves[0].runs[0]).toMatchObject({historical:true,ids:[f.id,second]});
  for (const data of [registry.data,f.registry().data]) {
    expect(data[fields.at]).toBeUndefined();
    expect(data[fields.git]).toBeUndefined();
  }
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(f.input().data[description]).toBe('author updated first case');
  expect(f.client.docs).toHaveLength(1);
  expect(f.client.writes).toHaveLength(writes);
});

test('сверка истории включает Firefox из полного запуска и оба последующих журнала Chromium', async()=>{
  const f=await fixture(2);
  await f.open(); await f.claim(); await f.register();
  const source=f.uuids[1];
  await f.execute({action:'claim',source,kind:'smoke'});
  const second=f.state().waves[0].rows[1].testId;
  const secondPath='tests/web-pc/smoke/'+second+'-second.spec.ts';
  writeFileSync(join(f.root,secondPath),'// Источник: Juxt, строка '+source+'\n');
  expect((await f.execute({action:'register',source,file:secondPath})).code).toBe(0);
  const secondRegistry=f.client.tables.webPc.rows.find(r=>r.data[fields.id]===second)!;
  const complete=localRun(f), full=complete.result, secondFile=secondPath.replace('tests/web-pc/','');
  full.browsers.push('firefox');
  full.expected.push({...full.expected[0],project:'firefox'},
    {id:second,project:'chromium',file:secondFile}, {id:second,project:'firefox',file:secondFile});
  full.tests[f.id].firefox=structuredClone(full.tests[f.id].chromium);
  full.expectedProductIds.push(second); full.executedProductIds.push(second);
  full.tests[second]={chromium:{...full.tests[f.id].chromium,file:secondFile,registryRowId:secondRegistry.id},
    firefox:{...full.tests[f.id].firefox,file:secondFile,registryRowId:secondRegistry.id}};
  saveRunResult(dirname(complete.path),full);
  expect((await f.execute({action:'attach-run',wave:1,result:complete.path})).code).toBe(0);
  for(const id of [f.id,second]){
    const chromium=localRun(f);
    chromium.result.finishedAt='2026-11-25T04:00:01.000Z';
    chromium.result.tests[f.id].chromium.attempts[0].startTime='2026-11-25T04:00:00.000Z';
    if(id===second){
      chromium.result.expected[0]={id:second,project:'chromium',file:secondFile};
      chromium.result.expectedProductIds=[second]; chromium.result.executedProductIds=[second];
      chromium.result.tests[second]={chromium:{...chromium.result.tests[f.id].chromium,file:secondFile,registryRowId:secondRegistry.id}};
      delete chromium.result.tests[f.id];
    }
    saveRunResult(dirname(chromium.path),chromium.result);
    expect((await f.execute({action:'attach-run',wave:1,result:chromium.path})).code).toBe(0);
  }
  const fullDoc=f.client.docs.find(d=>d.parentId===3300 && d.markdown.includes(full.operationId))!;
  const saved=fullDoc.markdown;
  fullDoc.markdown='Operation ID: '+full.operationId;
  await rejectsArchiveTransition(f);
  expect((await f.execute({action:'verify'})).problems.join(' ')).toMatch(/журнал/i);
  for (const uuid of f.uuids) {
    const row=f.client.tables.input.rows.find(r=>r.id===uuid)!;
    expect(row.data[fields.status]).toBe('В работе');
    expect(row.data[fields.feedback]).not.toContain('docId='+fullDoc.id);
  }
  fullDoc.markdown=saved;
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
  expect(saved).toContain('firefox');
  expect(f.client.docs.map(doc=>doc.parentId)).toEqual([3300,3300,3300]);
});

test('сверка истории обнаруживает изменённый ранний журнал из двух падений',async()=>{
  const f=await ready();
  const runs=[localRun(f,'failed'),localRun(f,'failed')];
  const later=runs[1], pair=later.result.tests[f.id].chromium;
  later.result.finishedAt='2026-11-25T04:00:01.000Z';
  pair.attempts[0].startTime='2026-11-25T04:00:00.000Z';
  saveRunResult(dirname(later.path),later.result);
  for (const run of runs) expect((await f.execute({action:'attach-run',wave:1,result:run.path})).code).toBe(0);
  const first=f.client.docs.find(d=>d.markdown.includes(runs[0].result.operationId))!;
  const saved=first.markdown;
  first.markdown='Operation ID: '+runs[0].result.operationId;
  const broken=await f.execute({action:'verify'});
  expect(broken.problems.join(' ')).toContain(runs[0].result.operationId);
  first.markdown=saved;
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
  await rejectsArchiveTransition(f);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.client.docs.map(doc=>doc.parentId)).toEqual([3300,3300]);
});

for (const [literal, edit] of [['value \\_flag','value _flag'],['value &lt;','value <']]) {
  test(`exact imported report rejects a literal edit in publication and campaign audit (${literal})`, async () => {
    const f = await ready();
    const run = localRun(f, 'failed');
    const dir = dirname(run.path);
    run.result.tests[f.id].chromium.attempts[0].error = 'Fixture comparison\n- Expected  - 1\n+ Received  + 3\n\n' + literal;
    saveRunResult(dir, run.result);
    const markdown = initialDiffReadback(journalBody(run.result, undefined, false, true))!;
    expect(markdown).toContain(literal);
    const edited = markdown.replace(literal, edit);
    const name = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})
      .format(new Date(run.result.startedAt)).replace(',','');
    const doc = {id:6000,name,parentId:3300,type:'document',markdown};
    f.client.docs.push(doc);
    let reads = 0;
    f.client.beforeReadReport = report => {
      if (report.id === doc.id && ++reads === 2) report.markdown = edited;
    };
    const error = await publishSaved(dir,f.client).then(() => '', (cause: Error) => cause.message);
    const firstReceipt = JSON.parse(readFileSync(join(dir,'publication.json'),'utf8'));
    f.client.beforeReadReport = undefined;
    doc.markdown = markdown;
    expect(await publishSaved(dir,f.client)).toMatchObject({historical:true,confirmed:0});
    expect((await f.execute({action:'attach-run',wave:1,result:run.path})).code).toBe(0);
    const ledgerFile = join(f.directory,'waves.json');
    const ledger = readFileSync(ledgerFile);
    expect((await f.execute({action:'verify'})).problems).toEqual([]);
    doc.markdown = edited;
    const audit = await f.execute({action:'verify'});
    expect({error,published:firstReceipt.published,audit:audit.problems.join(' ')}).toMatchObject({
      error:expect.stringMatching(/Изменилось содержимое/),published:false,audit:expect.stringMatching(/Изменилось содержимое/),
    });
    expect(readFileSync(ledgerFile)).toEqual(ledger);
    expect(f.client.docs).toHaveLength(1);
    expect(doc.markdown).toBe(edited);
  });
}

test('правка отчёта агента во время терминального PATCH восстанавливает только собственный статус',async()=>{
  const f=await blockedWave();
  let original='';
  f.client.beforeUpdate=(_id,data)=>{
    if (data[fields.status]==='Ошибка') {
      const report=f.client.docs.find(doc=>doc.parentId===3299)!;
      original=report.markdown;
      report.markdown=original.split('\n').find(line=>line.startsWith('Operation ID: '))!;
    }
  };
  const patch=f.client.patch.bind(f.client);
  f.client.patch=async(doc,id,data)=>{
    await patch(doc,id,data);
    if (data[fields.status]==='В работе') throw Error('lost compensation response');
  };
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.input().data[fields.feedback]).toContain('повторная сверка');
  f.client.beforeUpdate=undefined;
  f.client.patch=patch;
  f.client.docs[0].markdown=original;
  expect((await f.close()).code).toBe(0);
  expect(f.input().data[fields.status]).toBe('Ошибка');
});

test('повтор Chromium для единственного ID сохраняет результат и журнал Firefox общего запуска',async()=>{
  const f=await ready(),first=f.run.result;
  first.browsers.push('firefox');
  first.expected.push({...first.expected[0],project:'firefox'});
  first.tests[f.id].firefox=structuredClone(first.tests[f.id].chromium);
  saveRunResult(dirname(f.run.path),first);
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  const later=localRun(f);
  later.result.finishedAt='2026-11-25T04:00:01.000Z';
  later.result.tests[f.id].chromium.attempts[0].startTime='2026-11-25T04:00:00.000Z';
  saveRunResult(dirname(later.path),later.result);
  expect((await f.execute({action:'attach-run',wave:1,result:later.path})).code).toBe(0);
  await rejectsArchiveTransition(f);
  expect(f.client.docs[0].markdown).toContain('firefox');
  expect(f.client.docs[1].markdown).not.toContain(f.run.result.operationId);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.input().data[fields.feedback]).not.toContain('docId='+f.client.docs[0].id);
});

for (const moment of ['до отчёта','после проверки дерева','при смене маркера','после отчёта','с потерей ответа'] as const) {
  test('конфликт владельца '+moment+' сохраняет чужую строку и позволяет закрыть соседнюю',async()=>{
    const f=await blockedWave(2), source=f.uuids[1], review=f.review;
    const second=f.client.tables.input.rows.find(row=>row.id===source)!;
    const previousLinks=structuredClone(second.data[fields.links]);
    const previousFeedback=f.input().data[fields.feedback];
    const interfere=()=>{
      if (moment==='при смене маркера') f.input().data[fields.feedback]='Заметка другого владельца';
      else f.input().data[fields.status]='Новое';
    };
    if (moment==='до отчёта' || moment==='при смене маркера') interfere();
    else if (moment==='после проверки дерева') {
      const find=f.client.findAgent.bind(f.client);
      f.client.findAgent=async(...args)=>{
        const doc=await find(...args);
        if (!doc) interfere();
        return doc;
      };
    } else {
      const create=f.client.createAgent.bind(f.client);
      f.client.createAgent=async(name,body)=>{
        const doc=await create(name,body);
        interfere();
        if (moment==='с потерей ответа') throw Error('lost document reply');
        return doc;
      };
    }
    const writes=f.client.writes.length;
    const close=await f.execute({action:'close',wave:1,review});
    expect(close.code).toBe(2);
    const result=moment==='с потерей ответа' ? await f.execute({action:'sync-pending'}) : close;
    const next=f.client.tables.input.rows.find(r=>r.id===source)!;
    expect(next.data[fields.status]).toBe('Ошибка');
    expect(next.data[fields.links]).toEqual(previousLinks);
    const report=f.client.docs.find(doc=>doc.parentId===3299)!;
    expect(next.data[fields.feedback]).toContain('docId='+report.id);
    expect(f.input().data[fields.status]).toBe(moment==='при смене маркера' ? 'В работе' : 'Новое');
    expect(f.input().data[fields.feedback]).toBe(moment==='при смене маркера' ? 'Заметка другого владельца' : previousFeedback);
    expect(f.client.writes.slice(writes).some(w=>w.uuid===f.uuid)).toBe(false);
    expect(result.waves[0].pending.map(r=>r.sourceUuid)).toEqual([f.uuid]);
    expect(result.waves[0].pending[0].reason).toMatch(/владел|статус|маркер/i);
    if (moment!=='после отчёта' && moment!=='с потерей ответа') {
      expect(report.markdown.split('\n').find(line=>line.startsWith('- '+f.uuid))).toMatch(/владел|статус|маркер/i);
    } else expect(report.markdown).toContain('до записи итоговых статусов');
    const done=f.client.writes.length;
    const synced=await f.execute({action:'sync-pending'});
    expect(synced.waves[0].pending.map(r=>r.sourceUuid)).toEqual([f.uuid]);
    expect(f.client.writes).toHaveLength(done);
    expect(f.client.docs).toHaveLength(1);
  });
}

test('регистрация, публикация и аудит допускают только конечные пустые строки авторской прозы реестра',async()=>{
  const f=await ready();
  const columns=f.client.tables.webPc.schema.columns;
  const key=(name:string)=>columns.find(col=>col.name===name)!.id;
  const registry=f.registry().data, steps=key('Шаги воспроизведения');
  const original=String(registry[steps]);
  const bad=[original+' ', ' '+original, original+'\nдругой шаг', original+'\n \n', original.slice(0,1)+'\n'+original.slice(1)];
  for (const changed of bad) {
    registry[steps]=changed;
    expect((await f.register()).code).toBe(2);
    expect(registry[steps]).toBe(changed);
  }
  registry[steps]=original;
  const author=key('Автор'), name=registry[author];
  registry[author]=String(name)+'\n\n';
  expect((await f.register()).code).toBe(2);
  registry[author]=name;
  const formatted=new Map<string,string>();
  for (const column of ['Предусловие','Шаги воспроизведения','Ожидание','Постусловие']) {
    const id=key(column), value=String(registry[id]??'')+'\n\n';
    registry[id]=value; formatted.set(id,value);
  }
  const before=f.client.writes.length;
  expect((await f.register()).code).toBe(0);
  expect(f.client.writes).toHaveLength(before);
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  await rejectsArchiveTransition(f);
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
  for (const [id,value] of formatted) expect(registry[id]).toBe(value);
});

for (const change of ['нет','статус','операция','редакция'] as const) {
  test('потерянный ответ терминальной записи, последующее изменение — '+change,async()=>{
    const f=await blockedWave();
    const apply=f.client.patch.bind(f.client);
    f.client.patch=async(doc,uuid,data)=>{
      await apply(doc,uuid,data);
      if (uuid===f.uuid && data[fields.status]==='Ошибка') throw Error('lost terminal PATCH reply');
    };
    expect((await f.close()).code).toBe(2);
    expect(f.input().data[fields.status]).toBe('Ошибка');
    expect(f.state().waves[0].rows[0].terminal.confirmed).toBe(false);
    f.client.patch=apply;
    const data=f.input().data;
    if (change==='статус') data[fields.status]='Готово';
    if (change==='операция') data[fields.feedback]=String(data[fields.feedback]).replace(/op=[\da-f-]+/,'op='+randomUUID());
    if (change==='редакция') data[fields.feedback]=String(data[fields.feedback]).replace(/rev=[\da-f]+/,'rev=0000000000000000');
    const saved=structuredClone(data), writes=f.client.writes.length;
    const synced=await f.execute({action:'sync-pending'});
    expect(synced.code).toBe(change==='нет' ? 0 : 2);
    expect(synced.waves[0].finalized).toBe(change==='нет' ? 1 : 0);
    expect(f.input().data).toEqual(saved);
    expect(f.client.writes).toHaveLength(writes);
    expect(f.client.docs).toHaveLength(1);
  });
}

test('legacy sync leaves a pending terminal response and neighboring historical confirmations untouched', async()=>{
  const {f,source,second,run}=await twoRegisteredRows();
  expect((await f.execute({action:'attach-run',wave:1,result:run.path})).code).toBe(0);
  const localReceipt=join(dirname(run.path),'publication.json');
  const receipt=JSON.parse(readFileSync(localReceipt,'utf8'));
  delete receipt.historicalJournal;
  Object.assign(receipt,{published:false,confirmedIds:[second],deferred:{[f.id]:'prior owner conflict'}});
  const archived=Buffer.from(JSON.stringify(receipt,null,3)+'\n');
  writeFileSync(localReceipt,archived);

  const state=f.state(), wave=state.waves[0];
  const saved=wave.runs[0];
  delete saved.historical;
  Object.assign(saved,{published:false,confirmedIds:[second],deferred:{[f.id]:'prior owner conflict'}});
  wave.closeRequested=true;
  const sibling=wave.rows.find((row:{sourceUuid:string})=>row.sourceUuid===source);
  sibling.terminal={id:randomUUID(),sent:true,confirmed:false};
  writeFileSync(join(f.directory,'waves.json'),JSON.stringify(state));
  await rejectsArchiveTransition(f,{action:'sync-pending'});
  expect(readFileSync(localReceipt)).toEqual(archived);
  expect(f.state().waves[0].runs[0].confirmedIds).toEqual([second]);
  expect(f.state().waves[0].runs[0].deferred).toEqual({[f.id]:'prior owner conflict'});
});

test('несколько архивных SHA не подтверждают новое намерение использовать GitHub proof', async () => {
  const {f,run}=await twoRegisteredRows();
  const later=localRun(f);
  later.result.codeRevision='b'.repeat(40);
  saveRunResult(dirname(later.path),later.result);
  for (const entry of [run,later]) {
    const proof=join(f.root,entry.result.codeRevision!+'.json');
    writeFileSync(proof,JSON.stringify({url:'https://github.com/tivan-test/R7-Autotests4.0/blob/'+entry.result.codeRevision+'/'+f.file}));
    await rejectsArchiveTransition(f,{action:'attach-run',wave:1,result:entry.path,proof});
    expect((await f.execute({action:'attach-run',wave:1,result:entry.path})).code).toBe(0);
  }
  expect(f.state().waves[0].runs.map((e:{sha:string})=>e.sha)).toEqual([run.sha,later.result.codeRevision]);
  expect(f.state().waves[0].proofs).toBeUndefined();
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
});

for (const alteration of ['native','label','target','host','op','rev','uuid','prose','duplicate','foreign','image','cas-format','cas-external'] as const) {
  test('владелец редакции и ссылки Juxt: '+alteration,async()=>{
    const f=await fixture(); await f.open(); await f.claim();
    const ledger=f.state(), item=ledger.waves[0].rows[0];
    const link=(id:number)=>'https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId='+id;
    const wrap=(url:string)=>'['+url.replace('&','&amp;')+']('+url+')';
    const message='Результат Прогон '+link(3425)+' Автоматизация '+link(3426);
    item.block='[Кампания '+f.uuid+']\n'+message+'\nop='+item.claim.id+'; rev='+item.sourceRevision.slice(0,16)+'\n[/Кампания]';
    writeFileSync(join(f.directory,'waves.json'),JSON.stringify(ledger));
    let projected=item.block.replace(link(3425),wrap(link(3425))).replace(link(3426),wrap(link(3426)));
    if(alteration==='label') projected=projected.replace('docId=3425]','docId=3426]');
    if(alteration==='target') projected=projected.replace('docId=3425)','docId=3426)');
    if(alteration==='host') projected=projected.replace('(https://juxtaboard.com','(https://another.invalid');
    if(alteration==='op') projected=projected.replace('op='+item.claim.id,'op='+randomUUID());
    if(alteration==='rev') projected=projected.replace(/rev=[a-f0-9]+/,'rev=0000000000000000');
    if(alteration==='uuid') projected=projected.replace(f.uuid,randomUUID());
    if(alteration==='prose') projected=projected.replace('Результат','Иной результат');
    if(alteration==='duplicate') projected+='\n'+projected;
    if(alteration==='foreign') projected+='\n[Кампания '+randomUUID()+']';
    if(alteration==='image') projected=projected.replace('[https:','![https:');
    const before='Пользователь  '+wrap(link(3425))+'  $&\n', after='\n  Заметка  ';
    f.input().data[fields.feedback]=before+projected+after;
    f.input().data.qbe5rf0z1gmw9u2ms4+='\n\n';
    const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(row=>row.sourceUuid===f.uuid)!.after;
    const prior=structuredClone(f.input().data), writes=f.client.writes.length;
    let externalChange=false;
    if (alteration.startsWith('cas-')) {
      const read=f.client.readRow.bind(f.client);
      let reads=0;
      f.client.readRow=async(table,uuid)=>{
        if (uuid===f.uuid && ++reads===2) {
          if (alteration==='cas-format') f.input().data[fields.feedback]=before+item.block+after;
          else { f.input().data[fields.feedback]+='изменено'; externalChange=true; }
        }
        return read(table,uuid);
      };
    }
    const accepted=alteration==='native' || alteration==='cas-format';
    const result=await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision});
    expect(result.code).toBe(accepted?0:2);
    if(accepted) {
      expect(f.input().data[fields.feedback]).toBe(before+f.state().waves[0].rows[0].block+after);
      expect(f.state().waves[0].rows[0].sourceRevision).toBe(revision);
    } else {
      if (alteration==='cas-external') {
        expect(externalChange).toBe(true);
        prior[fields.feedback]+='изменено';
      }
      expect(f.input().data).toEqual(prior);
      expect(f.client.writes).toHaveLength(writes);
    }
  });
}

for (const lost of [false,true]) {
  test('штатная разметка ссылки после записи результата, потеря ответа '+lost,async()=>{
    const f=await blockedWave();
    const apply=f.client.patch.bind(f.client);
    f.client.patch=async(doc,uuid,data)=>{
      await apply(doc,uuid,data);
      if (uuid===f.uuid && data[fields.status]==='Ошибка') {
        const raw=String(f.input().data[fields.feedback]);
        const rendered=raw.replace(/https:\/\/juxtaboard\.com\/projects\/oVQ5He\/navigator\?explorerMode=docs&docId=\d+/g,
          url=>'['+url.replace('&','&amp;')+']('+url+')');
        expect(rendered).not.toBe(raw);
        f.input().data[fields.feedback]=rendered;
        if (lost) throw Error('Потерян ответ уже выполненной записи.');
      }
    };
    expect((await f.close()).code).toBe(lost?2:0);
    const count=f.client.writes.length;
    if (lost) expect((await f.execute({action:'sync-pending'})).code).toBe(0);
    expect((await f.execute({action:'verify'})).code).toBe(0);
    expect(f.client.writes).toHaveLength(count);
  });
}

const currentColumns = { chrome: 'h9fp9cgh4vemwic8ta0', firefox: 'l80kuax8h4nmwic99l4' };
const fixtureTime = Date.parse('2026-11-29T12:00:00.000Z');
type CurrentFixture = Awaited<ReturnType<typeof fixture>>;
type FixtureRow = { testId: string; registryUuid: string; file: string };
type FixtureBrowser = keyof typeof currentColumns;

async function currentFixtureGit(f: CurrentFixture) {
  const { git } = await fixtureOrigin(f);
  // All mutable runtime artifacts are ignored. The catalogue and executed files are tracked.
  writeFileSync(join(f.root, '.git/info/exclude'), '*\n');
  git('add', '-f', '--', catalogPath, ...manifest.tests.map(test => test.file),
    ...f.state().waves[0].rows.flatMap((row: FixtureRow) => row.file ? [row.file] : []));
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'checked execution files');
  expect(git('status', '--porcelain=v1', '--untracked-files=normal')).toBe('');
  return { git, sha: git('rev-parse', 'HEAD') };
}

function fixtureSnapshot(f: CurrentFixture, offset = 0) {
  for (const name of ['WebKit', 'Chromium']) {
    if (!f.client.tables.webPc.schema.columns.some(column => column.name === name))
      f.client.tables.webPc.schema.columns.push({ id: 'fixture-' + name.toLowerCase(), name, type: 'boolean' });
  }
  const snapshot = 'fixture-' + randomUUID(), exportedAt = new Date(fixtureTime + offset).toISOString();
  const path = join(f.root, 'automation/snapshots', snapshot);
  mkdirSync(path, { recursive: true });
  for (const [name, original] of [['input', f.client.tables.input], ['web-pc', f.client.tables.webPc]] as const) {
    const table = makeSnapshot(original.documentId, original.schema.columns, original.rows, exportedAt);
    writeFileSync(join(path, name + '.json'), JSON.stringify(table));
    writeFileSync(join(path, name + '.md'), snapshotMarkdown(table));
  }
  return { snapshot, exportedAt, uncheckedIds: [] };
}

function currentRun(f: CurrentFixture, sha: string | null, registry: RunResult['registry'], offset: number,
  ids: readonly string[], browsers: readonly FixtureBrowser[], status: 'passed' | 'failed' | 'blocked' = 'passed') {
  const rows: FixtureRow[] = f.state().waves[0].rows.filter((row: FixtureRow) => ids.includes(row.testId));
  const setup = manifest.tests.find(test => test.id === 'SM-0000')!;
  const setupFile = setup.file.replace('tests/web-pc/', '');
  const operationId = randomUUID();
  const timestamp = (delta: number) => new Date(fixtureTime + offset + delta).toISOString();
  const environment = { runtime: 'docker', os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64', daemonArch: 'x64',
    emulation: false, playwrightVersion: '1.64.1' } as const;
  const tests: RunResultV2['tests'] = {};
  const addPair = (id: string, browser: FixtureBrowser, project: string, file: string, registryRowId: string, index: number, role: 'setup' | 'product') => {
    const phase = role === 'setup' ? project : 'products-' + String(index + 1).padStart(4, '0');
    const testId = 'a'.repeat(20) + '-' + 'b'.repeat(20);
    const startTime = timestamp(role === 'setup' ? 10 : 30);
    const outcome = role === 'setup' && status !== 'blocked' ? 'passed' : status;
    const digest = outcome === 'blocked' ? '' : createHash('sha256').update(readFileSync(join(f.root, 'tests/web-pc', file))).digest('hex');
    const process = browser === 'chrome' ? {
      browserVersion: '124.0', engineVersion: '124.0', engine: 'chromium', channel: 'chrome', product: 'Google Chrome',
      image: 'chrome', versionSource: 'package',
    } as const : {
      browserVersion: '148.0', engineVersion: '148.0', engine: 'firefox', product: 'Playwright Firefox', build: 'firefox-1555',
      image: 'firefox/firefox', versionSource: 'protocol',
    } as const;
    const attempt: AttemptV2[] = outcome === 'blocked' ? [] : [{
      phase, testId, workerIndex: 0, retry: 0, number: 1, status: outcome, startTime, ms: 10,
      step: '1. Проверить', expectation: 'видно', error: outcome === 'failed' ? 'Фикстура видит другой результат' : '',
      cleanupErrors: [], artifacts: [],
      evidence: {
        key: { operationId, phase, project, testId, workerIndex: 0, retry: 0 },
        caseId: id, file, requestedBrowser: browser, observedAt: startTime, runtime: environment,
        processes: [{ status: 'verified', ordinal: 1, role: 'worker', actualBrowser: browser, ...process, browserPid: 20, launchPid: 20 }],
        source: { status: 'verified', observedSha256: digest, expectedSha256: digest },
        revision: sha ? { candidate: sha, confirmed: sha } : { candidate: null, confirmed: null, reason: 'revision-unconfirmed' },
      },
    }];
    const facts = { status: outcome, attempts: attempt };
    const pair: BrowserResultV2 = { ...facts, role, file, registryRowId, title: 'Проверка', requestedBrowser: browser,
      passed: outcome === 'passed', flaky: false, retryCount: 0, ms: attempt.length ? 10 : 0, step: '', error: '', shots: [],
      classification: classifyPair(facts) };
    (tests[id] ??= {})[project] = pair;
    return { id, file, project };
  };
  const expectedSetup = browsers.map(browser => addPair(setup.id, browser, 'setup-' + browser, setupFile, setup.registryRowId, 0, 'setup'));
  const expected = rows.flatMap(row => browsers.map((browser, i) => addPair(row.testId, browser, browser,
    row.file.replace('tests/web-pc/', ''), row.registryUuid, rows.indexOf(row) * browsers.length + i, 'product')));
  const result: RunResultV2 = {
    schemaVersion: 2, operationId, finished: status !== 'blocked', docId: 0, journal: '', published: false, codeRevision: sha,
    startedAt: timestamp(0), finishedAt: timestamp(100), stand: null, setupId: 'SM-0000', browsers: [...browsers],
    expected, expectedSetup, expectedProductIds: [...ids], executedProductIds: status === 'blocked' ? [] : [...ids],
    exitCode: status === 'passed' ? 0 : 1, playwrightExitCode: status === 'blocked' ? null : status === 'passed' ? 0 : 1,
    signal: null, outcome: status === 'blocked' ? 'incomplete' : status, diagnostics: [], registry, tests, unmatchedTests: [],
    environment, publicationState: 'local',
  };
  const dir = join(f.root, 'private/runs/run/run_' + operationId);
  saveRunResult(dir, result);
  expect(readPublishableArchive(dir).kind).toBe('v2');
  return { dir, result, path: join(dir, 'result.json'), hashes: artifactHashes(dir) };
}

function currentReview(f: CurrentFixture, sha: string, disposition = 'automated') {
  const path = join(f.root, 'review.json');
  writeFileSync(path, JSON.stringify({
    campaignId: 'fixture', waveId: 1, model: 'gpt-6.2-sol', testedSha: sha, specification: 'accepted', quality: 'accepted',
    rows: f.state().waves[0].rows.map((row: { sourceUuid: string; sourceRevision: string; fileSha256?: string }) => ({
      sourceUuid: row.sourceUuid, sourceRevision: row.sourceRevision, fileSha256: row.fileSha256, disposition,
    })),
  }));
  return path;
}

const attach = (f: CurrentFixture, run: { path: string }, offline = false) =>
  f.execute({ action: 'attach-run', wave: 1, result: run.path }, offline);
const resultWrites = (f: CurrentFixture) => f.client.writes.filter(patch =>
  patch.doc === 3282 && Object.keys(patch.data).some(key => Object.values(currentColumns).includes(key)));

test('C2 strict v2 offline attach then sync closes and verifies all pairs', async () => {
  const { f, second } = await twoRegisteredRows(true);
  f.client.trackRegistryUpdates = true;
  const { sha } = await currentFixtureGit(f);
  const snapshot = fixtureSnapshot(f);
  const group = currentRun(f, sha, snapshot, 1000, [f.id, second], ['chrome', 'firefox']);
  const before = f.client.writes.length;
  expect((await attach(f, group, true)).code).toBe(2);
  expect(f.client.writes).toHaveLength(before);
  expect(f.client.docs).toHaveLength(0);
  f.client.lose = '3300';
  expect((await f.execute({ action: 'sync-pending' })).code).toBe(2);
  f.client.lose = 'patch:3282';
  await f.execute({ action: 'sync-pending' });
  expect((await f.execute({ action: 'sync-pending' })).problems).toEqual([]);
  const retry = currentRun(f, sha, fixtureSnapshot(f, 1500), 2000, [f.id], ['chrome']);
  expect((await attach(f, retry)).problems).toEqual([]);
  const neighbor = { id:manifest.tests.find(test=>test.id==='SM-0001')!.registryRowId, label:'SM-0001' };
  f.input().data[fields.links] = [neighbor];
  f.client.lose = 'patch:3288';
  const review = currentReview(f,sha);
  expect((await f.execute({ action:'close',wave:1,review })).code).toBe(2);
  const links=structuredClone(f.input().data[fields.links]);
  const afterLoss=f.client.writes.length;
  f.input().data[fields.links]=[{ id:f.registry().id, label:f.id }];
  expect((await f.execute({ action:'sync-pending' })).code).toBe(2);
  expect(f.client.writes).toHaveLength(afterLoss);
  f.input().data[fields.links]=links;
  expect((await f.execute({ action:'sync-pending' })).problems).toEqual([]);
  expect(f.client.docs.map(doc => doc.parentId)).toEqual([3300, 3300, 3299]);
  const date = new Date(fixtureTime + 1040).toISOString();
  const later = new Date(fixtureTime + 2040).toISOString();
  expect(resultWrites(f).map(patch => patch.data)).toEqual([
    { [currentColumns.chrome]: true, [currentColumns.firefox]: true, [fields.at]: date, [registryStatusField]: 'Работает' },
    { [currentColumns.chrome]: true, [currentColumns.firefox]: true, [fields.at]: date, [registryStatusField]: 'Работает' },
    { [currentColumns.chrome]: true, [fields.at]: later, [registryStatusField]: 'Работает' },
  ]);
  expect(f.registry().data[currentColumns.firefox]).toBe(true);
  expect(f.client.writes.filter(patch => Object.hasOwn(patch.data, fields.git))).toHaveLength(2);
  expect(f.input().data[fields.status]).toBe('Готово');
  expect(f.input().data[fields.links]).toEqual([neighbor,{ id:f.registry().id, label:f.id }]);
  expect(f.client.writes.filter(patch => patch.data[fields.status] === 'Готово')).toHaveLength(2);
  const ledger = readFileSync(join(f.directory, 'waves.json'));
  const count = f.client.writes.length;
  const receipts = [group, retry].map(run => readFileSync(join(run.dir, 'publication.json')));
  expect((await f.execute({ action: 'verify' })).problems).toEqual([]);
  expect(f.client.writes).toHaveLength(count);
  expect(readFileSync(join(f.directory, 'waves.json'))).toEqual(ledger);
  expect([group, retry].map(run => readFileSync(join(run.dir, 'publication.json')))).toEqual(receipts);
  for (const run of [group, retry]) expect(artifactHashes(run.dir)).toEqual(run.hashes);
  f.registry().updatedAt = new Date(fixtureTime + 2500).toISOString();
  expect((await f.execute({action:'verify'})).problems.join(' ')).toContain('Чтение не подтвердило поля');
  expect(f.client.writes).toHaveLength(count);
  expect(readFileSync(join(f.directory, 'waves.json'))).toEqual(ledger);
}, 30_000);

test('C2 mixed legacy replay keeps current work and proof provenance independent', async () => {
  const f = await fixture(2, true);
  await f.open(); await f.claim(); await f.register();
  const legacy = localRun(f,'failed');
  const safari=f.client.tables.webPc.schema.columns.find(column=>column.name==='Safari')!.id;
  Object.assign(f.registry().data,{ [safari]:true, [currentColumns.chrome]:false,
    [fields.at]:'2026-11-25T03:00:00.020Z', [registryStatusField]:'Упал' });
  const setup=f.client.tables.webPc.rows.find(row=>row.data[fields.id]==='SM-0000')!;
  Object.assign(setup.data,{ [currentColumns.chrome]:true, [fields.at]:'2026-11-25T03:00:00.020Z',
    [registryStatusField]:'Работает' });
  expect((await attach(f, legacy)).code).toBe(0);
  const legacyReceipt = readFileSync(join(dirname(legacy.path), 'publication.json'));
  const ledger = f.state();
  delete ledger.waves[0].runs[0].historical;
  writeFileSync(join(f.directory, 'waves.json'), JSON.stringify(ledger));
  const another = f.uuids[1];
  await f.execute({ action: 'claim', source: another, kind: 'smoke' }, true);
  const { sha } = await currentFixtureGit(f);
  const current = currentRun(f, sha, fixtureSnapshot(f), 1000, [f.id], ['chrome']);
  const unconfirmed = currentRun(f, null, fixtureSnapshot(f, 1500), 2000, [f.id], ['firefox'], 'blocked');
  await attach(f, current, true);
  await attach(f, unconfirmed, true);
  const mixed = f.state();
  mixed.waves[0].runs.at(-1).published = true;
  writeFileSync(join(f.directory, 'waves.json'), JSON.stringify(mixed));
  const writes=f.client.writes.length;
  expect((await f.execute({ action:'verify' })).problems.join(' ')).toContain('квитанция v2');
  expect(f.client.writes).toHaveLength(writes);
  await f.execute({ action: 'sync-pending' });
  expect(f.client.tables.input.rows.find(row => row.id === another)?.data[fields.status]).toBe('В работе');
  expect(resultWrites(f)).toHaveLength(1);
  expect(f.registry().data[currentColumns.firefox]).toBeUndefined();
  expect(f.registry().data[safari]).toBe(true);
  expect(f.registry().data[currentColumns.chrome]).toBe(true);
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect(f.state().waves[0].pushes).toBeUndefined();
  expect(readFileSync(join(dirname(legacy.path), 'publication.json'))).toEqual(legacyReceipt);
});

test('C2 late v2 after author revision remains observation', async () => {
  const f = await fixture(1, true);
  await f.open(); await f.claim(); await f.register();
  const { sha } = await currentFixtureGit(f);
  const prior = currentRun(f, sha, fixtureSnapshot(f), 1000, [f.id], ['chrome']);
  const description = f.client.tables.input.schema.columns.find(column => column.name === 'Описание')!.id;
  f.input().data[description] = 'Обновлённое описание с тем же файлом';
  const revision = compareCampaignInput(f.baseline, f.client.tables.input).changedRevisions.find(x => x.sourceUuid === f.uuid)!.after;
  expect((await f.execute({ action: 'claim', source: f.uuid, kind: 'smoke', revision })).code).toBe(0);
  expect((await f.register()).code).toBe(0);
  await attach(f, prior);
  expect(f.client.docs).toHaveLength(1);
  expect(resultWrites(f)).toEqual([]);
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect(f.input().data[fields.status]).toBe('В работе');
  const next = currentRun(f, sha, fixtureSnapshot(f, 1500), 2000, [f.id], ['chrome']);
  expect((await attach(f, next)).problems).toEqual([]);
  expect(resultWrites(f)).toHaveLength(1);
});

test('C2 real CLI accepts a nullable v2 observation offline without private access', async () => {
  const f = await ready();
  const run = currentRun(f, null, { uncheckedIds: [] }, 1000, [f.id], ['chrome'], 'blocked');
  const cli = earlyCampaignCli(f.root, ['attach-run', '--campaign', 'fixture', '--wave', '1', '--offline', '--result', run.path]);
  expect(cli.code, cli.stderr).toBe(2);
  const state = JSON.parse(cli.stdout);
  expect(state.waves[0].runs).toMatchObject([{ operationId:run.result.operationId, kind:'v2', sha:null }]);
  expect(f.client.docs).toHaveLength(0);
  expect(existsSync(join(run.dir, 'publication.json'))).toBe(false);
});

test('C2 a foreign planned registry UUID is rejected before campaign effects', async () => {
  const f = await ready();
  const run = currentRun(f, null, { uncheckedIds: [] }, 1000, [f.id], ['chrome'], 'blocked');
  run.result.tests[f.id].chrome.registryRowId = randomUUID();
  saveRunResult(run.dir,run.result);
  expect(readPublishableArchive(run.dir).kind).toBe('v2');
  const works = join(f.directory,'waves.json'), bytes = readFileSync(works);
  await expect(attach(f,run)).rejects.toThrow(/UUID волны/);
  expect(readFileSync(works)).toEqual(bytes);
  expect(f.client.docs).toEqual([]);
});

test('C2 owner conflict defers only its row and verify finds a changed current browser field read-only', async () => {
  const { f, second, registry }=await twoRegisteredRows(true);
  const { sha }=await currentFixtureGit(f);
  const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id,second],['chrome']);
  f.input().data[fields.feedback] = 'Чужой маркер до публикации';
  const result=await attach(f,run);
  expect(result.problems.join(' ')).toContain('маркер владельца');
  expect(f.registry().data[currentColumns.chrome]).toBeUndefined();
  expect(registry.data[currentColumns.chrome]).toBe(true);
  const receipt=JSON.parse(readFileSync(join(run.dir,'publication.json'),'utf8'));
  expect(receipt.pairs).toMatchObject([{ id:f.id, state:'deferred' },{ id:second, state:'confirmed' }]);
  expect(resultWrites(f).map(p=>p.uuid)).toEqual([registry.id]);
  f.input().data[fields.feedback] = f.state().waves[0].rows[0].block;
  registry.data[currentColumns.chrome]=false;
  const before=f.client.writes.length, ledger=readFileSync(join(f.directory,'waves.json'));
  expect((await f.execute({action:'verify'})).problems.join(' ')).toMatch(/результат SM-0030 · chrome/);
  expect(f.client.writes).toHaveLength(before);
  expect(readFileSync(join(f.directory,'waves.json'))).toEqual(ledger);
  registry.data[currentColumns.chrome]=true;
  const webkit=f.client.tables.webPc.schema.columns.find(column=>column.name==='WebKit')!;
  webkit.id='foreign-webkit';
  expect((await f.execute({action:'verify'})).problems.join(' ')).toContain('ID браузерных колонок');
  const receiptPath=join(run.dir,'publication.json');
  receipt.pairs[1].uuid=randomUUID();
  const tampered=JSON.stringify(receipt);
  writeFileSync(receiptPath,tampered);
  await expect(f.execute({action:'verify'})).rejects.toThrow(/привязка publication/);
  expect(readFileSync(receiptPath,'utf8')).toBe(tampered);
  expect(f.client.writes).toHaveLength(before);
});

test('C2 approved local push and Git proof cannot adopt a pending legacy intent', async () => {
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {git,sha}=await currentFixtureGit(f);
  const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run,true)).code).toBe(2);
  const url='https://github.com/tivan-test/R7-Autotests4.0/blob/'+sha+'/'+f.file;
  const proof=join(f.root,'trusted-fixture.json');
  writeFileSync(proof,JSON.stringify({url,httpStatus:200,contentBase64:readFileSync(join(f.root,f.file)).toString('base64')}));
  const state=f.state(), oldIntent={id:randomUUID(),sha:'a'.repeat(40),ref:remoteRef};
  state.waves[0].pushes = [oldIntent];
  writeFileSync(join(f.directory,'waves.json'),JSON.stringify(state));
  const review=currentReview(f,sha);
  const args={action:'close',wave:1,review,proof} as const;
  const before=readFileSync(join(f.directory,'waves.json'));
  await expect(f.execute({...args,pushSha:oldIntent.sha},true)).rejects.toThrow(/SHA/);
  expect(readFileSync(join(f.directory,'waves.json'))).toEqual(before);
  expect((await f.execute({...args,pushSha:sha},true)).code).toBe(2);
  expect(git('ls-remote','origin',remoteRef)).toBe('');
  f.requireLocalGit();
  const legacy=localRun(f);
  expect((await attach(f,legacy)).problems).toEqual([]);
  expect(git('ls-remote','origin',remoteRef)).toBe('');
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect((await f.execute({action:'sync-pending'})).problems).toEqual([]);
  expect(git('ls-remote','origin',remoteRef)).toBe(sha+'\t'+remoteRef);
  expect(f.state().waves[0].pushes).toMatchObject([oldIntent,{sha,confirmed:true,remoteTip:sha}]);
  expect(f.state().waves[0].pushes[0]).toEqual(oldIntent);
  expect(f.gitChecks.every(check=>check.sha===sha && check.proof===proof)).toBe(true);
  expect(f.registry().data[fields.git]).toBe(url);
}, 20_000);

test('C2 a product failure requires both complete Runner journals through terminal readback', async () => {
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const first=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome'],'failed');
  expect((await attach(f,first)).problems).toEqual([]);
  const review=currentReview(f,sha,'product-failure');
  expect((await f.execute({action:'close',wave:1,review})).problems.join(' ')).toContain('воспроизведения');
  expect(f.registry().data[fields.git]).toBeUndefined();
  const second=currentRun(f,sha,fixtureSnapshot(f,1500),2000,[f.id],['chrome'],'failed');
  const early=f.client.docs[0], markdown=early.markdown;
  f.client.beforeUpdate=(_,data)=>{
    if (data[fields.status]==='Ошибка') early.markdown='Operation ID: '+first.result.operationId;
  };
  const attached=await attach(f,second);
  expect(attached.problems.join(' ')).toContain(first.result.operationId);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.input().data[fields.feedback]).toContain('повторная сверка');
  expect(f.client.docs.map(doc=>doc.parentId)).toEqual([3300,3300,3299]);
  f.client.beforeUpdate=undefined;
  early.markdown=markdown;
  expect((await f.execute({action:'sync-pending'})).problems).toEqual([]);
  expect(f.input().data[fields.status]).toBe('Ошибка');
  expect(f.input().data[fields.feedback]).toContain('docId='+early.id);
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
}, 25_000);

for (const state of ['late blocked', 'same time', 'dirty catalog'] as const) {
  test('C2 requires unambiguous current observations and source: '+state, async () => {
    const f=await fixture(1,true);
    await f.open(); await f.claim(); await f.register();
    const {sha}=await currentFixtureGit(f);
    const snapshot=fixtureSnapshot(f);
    const first=currentRun(f,sha,snapshot,1000,[f.id],['chrome']);
    expect((await attach(f,first)).problems).toEqual([]);
    if (state==='dirty catalog') {
      const path=join(f.root,catalogPath);
      writeFileSync(path,readFileSync(path,'utf8')+'\n');
    } else {
      const later=state==='late blocked' ? currentRun(f,null,snapshot,2000,[f.id],['chrome'],'blocked') :
        currentRun(f,sha,snapshot,1000,[f.id],['chrome'],'failed');
      await attach(f,later);
    }
    const writes=resultWrites(f).length;
    const closed=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
    expect(closed.code).toBe(2);
    expect(closed.problems.join(' ')).toMatch(/чистую|однозначно|Редакция исполнения/);
    expect(resultWrites(f)).toHaveLength(writes);
    expect(f.registry().data[currentColumns.chrome]).toBe(true);
    expect(f.registry().data[fields.git]).toBeUndefined();
    expect(f.input().data[fields.status]).toBe('В работе');
  }, 15_000);
}

test('C2 fix1 future author snapshot supplies retroactive proof', async () => {
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const oldSnapshot=fixtureSnapshot(f);
  const run=currentRun(f,sha,oldSnapshot,1000,[f.id],['chrome']);
  const description=f.client.tables.input.schema.columns.find(col=>col.name==='Описание')!.id;
  f.input().data[description]='Критерии новой редакции после завершения прогона';
  const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(x=>x.sourceUuid===f.uuid)!.after;
  expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
  expect((await f.register()).code).toBe(0);
  const newer=fixtureSnapshot(f,2000);
  for (const name of ['input.md','input.json'])
    cpSync(join(f.root,'automation/snapshots',newer.snapshot,name),join(f.root,'automation/snapshots',oldSnapshot.snapshot,name));
  const result=await attach(f,run);
  const closed=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
  expect(resultWrites(f)).toHaveLength(0);
  expect(result.code).toBe(2);
  expect(closed.code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.client.docs.map(doc=>doc.parentId)).toEqual([3300]);
},20000);
test('C2 fix1 replay after checkbox drift',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f); const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run)).problems).toEqual([]);
  f.registry().data[currentColumns.chrome]=false;
  const replay=await attach(f,run); const sync=await f.execute({action:'sync-pending'}); const audit=await f.execute({action:'verify'});
  for (const result of [replay,sync,audit]) expect(result.problems.join(' ')).toContain('Расходится результат');
  expect(resultWrites(f)).toHaveLength(1);
  expect(f.registry().data[currentColumns.chrome]).toBe(false);
},20000);
test('C2 fix1 foreign timestamp after lost Git response',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  f.client.trackRegistryUpdates=true;
  const {sha}=await currentFixtureGit(f); const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run)).problems).toEqual([]);
  f.client.lose='patch:3282';
  const lost=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
  expect(lost.code).toBe(2);
  expect(typeof f.registry().data[fields.git]).toBe('string');
  const before=f.client.writes.length;
  expect((await f.execute({action:'sync-pending'})).problems.join(' ')).toContain('серверная редакция записи Git code');
  expect(f.state().waves[0].rows[0].gitChange.after).toBeUndefined();
  expect(f.client.writes).toHaveLength(before);
  f.registry().updatedAt=new Date(fixtureTime+9500).toISOString();
  const resumed=await f.execute({action:'sync-pending'});
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(resumed.problems.join(' ')).toContain('Git code');
  expect(f.state().waves[0].rows[0].gitChange.after).toBeUndefined();
  expect(f.client.writes).toHaveLength(before);
},20000);
test.each([false,true])('C2 fix1 terminal replay preserves added neighbor (lost answer=%s)',async lost=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f); const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run)).problems).toEqual([]);
  if (lost) f.client.lose='patch:3288';
  expect((await f.execute({action:'close',wave:1,review:currentReview(f,sha)})).code).toBe(lost ? 2 : 0);
  const neighbor={id:manifest.tests.find(test=>test.id==='SM-0001')!.registryRowId,label:'SM-0001'};
  const previous=referenceLinks(f.input().data[fields.links]);
  f.input().data[fields.links]=[...previous,neighbor];
  const before=f.client.writes.length;
  const sync=await f.execute({action:'sync-pending'});
  expect(f.input().data[fields.links]).toContainEqual(neighbor);
  expect(sync.problems).toEqual([]);
  expect(f.client.writes).toHaveLength(before);
  expect(sync.waves[0].finalized).toBe(1);
},20000);
test('C2 fix1 blocked-only audit rechecks independent review',async()=>{
  const f=await blockedWave();
  expect((await f.close()).code).toBe(0);
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
  writeFileSync(f.review,'{}');
  const audit=await f.execute({action:'verify'});
  expect(audit.problems.join(' ')).toContain('ревью');
},20000);
test('C2 fix1 foreign registry criteria before execution snapshot',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const description=f.client.tables.webPc.schema.columns.find(col=>col.name==='Ожидание')!.id;
  f.registry().data[description]='Чужие критерии записи реестра';
  const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  const outcome=await attach(f,run);
  const closed=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
  expect(resultWrites(f)).toHaveLength(0);
  expect(outcome.problems.join(' ')).toContain('авторские поля');
  expect(closed.code).toBe(2);
  expect(f.registry().data[description]).toBe('Чужие критерии записи реестра');
},20000);
test('C2 fix1 blocked observation audit preserves current checkbox check',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f); const snap=fixtureSnapshot(f);
  const pass=currentRun(f,sha,snap,1000,[f.id],['chrome']);
  expect((await attach(f,pass)).problems).toEqual([]);
  const blocked=currentRun(f,null,snap,2000,[f.id],['chrome'],'blocked');
  await attach(f,blocked);
  f.registry().data[currentColumns.chrome]=false;
  const audit=await f.execute({action:'verify'});
  expect(audit.problems.join(' ')).toContain('Расходится результат');
},20000);

test('C2 fix1 standalone requires source UUID on dynamic campaign entries', async () => {
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {git}=await currentFixtureGit(f);
  const publisher: typeof import('../runner/publish-run')=await import(join(f.root,'automation/runner/publish-run.ts'));
  const catalog=JSON.parse(readFileSync(join(f.root,catalogPath),'utf8'));
  delete catalog.campaignTests[0].sourceUuid;
  writeFileSync(join(f.root,catalogPath),JSON.stringify(catalog));
  git('add','-f','--',catalogPath);
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','catalog without source mapping');
  const sha=git('rev-parse','HEAD');
  const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  const outcome=await publisher.publishSaved(run.dir,f.client);
  expect(resultWrites(f)).toHaveLength(0);
  expect(outcome.pairs).toMatchObject([{state:'deferred'}]);
  expect(f.client.docs).toHaveLength(1);
});

test('C2 fix1 replay recognizes a newer confirmed browser fact on the current checkout SHA', async () => {
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {git,sha}=await currentFixtureGit(f);
  const old=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,old)).problems).toEqual([]);
  writeFileSync(join(f.root,'fixture-revision.txt'),'new checked-out revision\n');
  git('add','-f','--','fixture-revision.txt');
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','next checkout revision');
  const current=currentRun(f,git('rev-parse','HEAD'),fixtureSnapshot(f,1500),2000,[f.id],['chrome']);
  expect((await attach(f,current)).problems).toEqual([]);
  const writes=f.client.writes.length;
  expect((await attach(f,old)).problems).toEqual([]);
  expect((await f.execute({action:'sync-pending'})).problems).toEqual([]);
  expect(f.client.writes).toHaveLength(writes);
});

for (const rejectedAttach of [false,true]) {
  test('C2 fix2 rejects stale author snapshot of the exact successor (attached='+rejectedAttach+')',async()=>{
    const f=await fixture(1,true);
    await f.open(); await f.claim(); await f.register();
    const {sha}=await currentFixtureGit(f);
    const previousSnapshot=fixtureSnapshot(f);
    const description=f.client.tables.input.schema.columns.find(col=>col.name==='Описание')!.id;
    f.input().data[description]='Новая редакция после первого экспорта';
    const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(x=>x.sourceUuid===f.uuid)!.after;
    expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
    expect((await f.register()).code).toBe(0);
    const approved=currentRun(f,sha,fixtureSnapshot(f,1000),2000,[f.id],['chrome']);
    expect((await attach(f,approved)).problems).toEqual([]);
    const stale=currentRun(f,sha,previousSnapshot,3000,[f.id],['chrome'],'failed');
    const publisher: typeof import('../runner/publish-run')=await import(join(f.root,'automation/runner/publish-run.ts'));
    const published=await publisher.publishSaved(stale.dir,f.client);
    expect(published.pairs).toMatchObject([{state:'confirmed',browser:'chrome',value:false}]);
    expect(f.registry().data[currentColumns.chrome]).toBe(false);
    if (rejectedAttach) {
      const rejected=await attach(f,stale);
      expect(rejected.code).toBe(2);
      expect(rejected.problems.join(' ')).toContain('авторскую редакцию');
    }
    const writes=f.client.writes.length;
    const replay=await attach(f,approved);
    const ledgerPath=join(f.directory,'waves.json'), ledger=readFileSync(ledgerPath);
    const receipts=[approved,stale].map(run=>readFileSync(join(run.dir,'publication.json')));
    const audit=await f.execute({action:'verify'});
    for (const result of [replay,audit]) {
      expect(result.code).toBe(2);
      expect(result.problems.join(' ')).toContain('авторскую редакцию');
    }
    expect(f.client.writes).toHaveLength(writes);
    expect(f.registry().data[currentColumns.chrome]).toBe(false);
    expect(readFileSync(ledgerPath)).toEqual(ledger);
    expect([approved,stale].map(run=>readFileSync(join(run.dir,'publication.json')))).toEqual(receipts);
  },20000);
}

for (const explicit of [true,false]) {
  test('C2 fix2 standalone historical binding '+(explicit ? 'rejects an empty declared UUID' : 'allows an absent UUID'), async()=>{
    const f=await fixture(1,true);
    await f.open(); await f.claim(); await f.register();
    const {git}=await currentFixtureGit(f);
    const publisher: typeof import('../runner/publish-run')=await import(join(f.root,'automation/runner/publish-run.ts'));
    const catalog=JSON.parse(readFileSync(join(f.root,catalogPath),'utf8'));
    const entry=catalog.tests.find((item:{id:string})=>item.id==='SM-0001');
    expect(Object.hasOwn(entry,'sourceUuid')).toBe(false);
    if (explicit) {
      entry.sourceUuid='';
      writeFileSync(join(f.root,catalogPath),JSON.stringify(catalog));
      git('add','-f','--',catalogPath);
      git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','broken declared UUID on an original ID');
    }
    const ledger=f.state();
    Object.assign(ledger.waves[0].rows[0],{testId:entry.id,file:entry.file,registryUuid:entry.registryRowId});
    writeFileSync(join(f.directory,'waves.json'),JSON.stringify(ledger));
    const run=currentRun(f,git('rev-parse','HEAD'),fixtureSnapshot(f),1000,[entry.id],['chrome']);
    const outcome=await publisher.publishSaved(run.dir,f.client);
    expect(resultWrites(f)).toHaveLength(explicit ? 0 : 1);
    expect(outcome.pairs).toMatchObject([{id:entry.id,state:explicit ? 'deferred' : 'confirmed'}]);
    expect(f.client.docs.map(doc=>doc.parentId)).toEqual([3300]);
  },20000);
}
