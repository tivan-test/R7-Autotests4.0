import { readNativeMarkdown } from './native-journal-fixture';
import { afterAll, afterEach, expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readCurrentSnapshot } from '../runner/backup';
import { ROOT } from '../runner/env';
import { type DocumentId, type Row } from '../runner/juxt';
import { captureBaseline, compareCampaignInput, initializeCampaign } from '../campaign/state';
import { CampaignJuxt, fields } from '../campaign/juxt';
import type { Request } from '../campaign/coordinator';
import manifest from '../catalog/web-pc.json';
import { journalBody } from '../runner/publish-run';
import { saveRunResult, type RunResult } from '../runner/run-result';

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
  beforeUpdate?: (uuid: string, data: Record<string, unknown>) => void;
  constructor() { super('fixture'); }
  protected override async requestTool<T>(tool: string, args: Record<string, unknown>): Promise<T> {
    const doc = Number(args.documentId) as DocumentId;
    const table = doc === 3288 ? this.tables.input : this.tables.webPc;
    const data = args.data as Record<string, unknown>;
    if (tool === 'datatable_get_schema') return { columns: table.schema.columns } as T;
    if (tool === 'datatable_get_rows') {
      const offset = Number(args.offset ?? 0), limit = Number(args.limit ?? 50);
      return { rows: structuredClone(table.rows.slice(offset, offset + limit)), total: table.rows.length, offset, limit } as T;
    }
    if (tool === 'datatable_update_row') {
      const uuid = String(args.rowId);
      if (uuid === this.omit) throw Error('отклонена запись конкретной строки');
      this.beforeUpdate?.(uuid, data);
      Object.assign(table.rows.find(r => r.id === uuid)!.data, data);
      this.writes.push({ doc, data, uuid });
    } else if (tool === 'datatable_create_row') {
      table.rows.push({ id: randomUUID(), data: structuredClone(data) });
      this.writes.push({ doc, data });
      if (this.lose === 'registry') { this.lose = ''; throw Error('lost reply'); }
      return { rowIds: [table.rows.at(-1)!.id] } as T;
    } else if (tool === 'doc_tree') return { nodes: this.docs.filter(d => d.parentId === args.rootDocumentId) } as T;
    else if (tool === 'doc_get_content') return this.docs.find(d => d.id === doc) as T;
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

async function fixture(n = 1) {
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
  const execute = (req: Request, offline = false) => coordinate({ root, directory, campaignId: 'fixture',
    offline, client: offline ? undefined : client, gitFile: async (sha, file) => 'https://github.com/tivan-test/R7-Autotests4.0/blob/' + sha + '/' + file }, req);
  const uuid = uuids[0], id = 'SM-0029', file = 'tests/web-pc/smoke/' + id + '-fixture.spec.ts';
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), '// Источник: Juxt, строка ' + uuid + '\n');
  const open = () => execute({ action: 'open', wave: 1 });
  const claim = () => execute({ action: 'claim', source: uuid, kind: 'smoke' });
  const register = () => execute({ action: 'register', source: uuid, file });
  const input = () => client.tables.input.rows.find(r => r.id === uuid)!;
  const registry = () => client.tables.webPc.rows.find(r => r.data[fields.id] === id)!;
  const state = () => JSON.parse(readFileSync(join(directory, 'waves.json'), 'utf8'));
  return { root, client, uuid, uuids, directory, execute, open, claim, register, input, registry, id, file, state, baseline };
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
test('потерянные ответы Runner и агента восстанавливаются по разным операциям и папкам', async () => {
  const f = await ready();
  f.client.lose = '3300';
  expect((await f.execute({ action: 'attach-run', wave: 1, result: f.run.path })).code).toBe(2);
  await f.execute({ action: 'sync-pending' });
  expect(f.input().data[fields.status]).toBe('В работе');
  f.client.lose = '3299';
  expect((await f.close()).code).toBe(2);
  expect((await f.execute({ action: 'sync-pending' })).code).toBe(0);
  expect(f.input().data[fields.status]).toBe('Готово');
  expect(f.input().data[fields.links]).toEqual([{ id: f.registry().id, label: f.id }]);
  expect(f.client.docs.map(d=>d.parentId)).toEqual([3300, 3299]);
  const writes = f.client.writes.length;
  expect((await f.execute({ action: 'sync-pending' })).code).toBe(0);
  expect(f.client.writes).toHaveLength(writes);
});

for (const during of [false, true]) test('изменение авторской редакции ' + (during ? 'во время' : 'до') + ' записи итога', async () => {
  const f = await ready();
  await f.execute({ action: 'attach-run', wave: 1, result: f.run.path });
  const edit = () => { f.input().data.qbe5rf0z1gmw9u2ms4 = 'Изменённый сценарий'; };
  if (during) f.client.beforeUpdate = (_uuid, data) => { if (data[fields.status] === 'Готово') edit(); };
  else edit();
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.client.writes.some(w=>w.data[fields.status] === 'Готово')).toBe(during);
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
  expect((await f.execute({action:'close',wave:1})).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('неизвестный исход регистрации с отсутствующим кандидатом не посылает повторное создание', async () => {
  const f=await fixture();
  await f.open(); await f.claim(); f.client.lose='registry'; await f.register();
  const row=f.registry(); f.client.tables.webPc.rows=f.client.tables.webPc.rows.filter(x=>x.id!==row.id);
  expect((await f.register()).code).toBe(2);
  expect(f.client.writes.filter(w=>w.doc===3282)).toHaveLength(1);
});

test('терминальное изменение сохраняет авторские заметки и подтверждённую предыдущую ссылку', async () => {
  const f=await ready();
  const existing=f.baseline.activeTests[3];
  f.input().data[fields.links]=[{id:existing.registryRowId,label:existing.id}];
  f.input().data[fields.feedback]='Заметка сверху\n'+f.input().data[fields.feedback]+'\nЗаметка снизу';
  await f.execute({action:'attach-run',wave:1,result:f.run.path});
  await f.close();
  expect(f.input().data[fields.links]).toEqual([{id:existing.registryRowId,label:existing.id},{id:f.registry().id,label:f.id}]);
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
  expect((await f.close()).code).toBe(2);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('flaky ожидает чистого подтверждения, а красный результат хранит реальную ссылку и конкретную причину', async () => {
  const f=await ready(),r=f.run.result;
  const p=r.tests[f.id].chromium;
  p.attempts.unshift({...p.attempts[0],status:'failed',step:'2. Найти карточку',error:'пустой список'});p.flaky=true;p.retryCount=1;
  saveRunResult(dirname(f.run.path),r);await f.execute({action:'attach-run',wave:1,result:f.run.path});expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  const g=await ready(),red=localRun(g,'failed');
  const fallen=red.result.tests[g.id].chromium;
  fallen.attempts.push({...fallen.attempts[0],number:2}); fallen.retryCount=1;
  saveRunResult(dirname(red.path),red.result);
  const review=JSON.parse(readFileSync(g.review,'utf8'));review.rows[0].disposition='product-failure';writeFileSync(g.review,JSON.stringify(review));
  await g.execute({action:'attach-run',wave:1,result:red.path});expect((await g.close()).code).toBe(0);
  expect(g.registry().data[fields.git]).toContain(red.sha);
  expect(g.input().data[fields.status]).toBe('Ошибка');
  expect(g.input().data[fields.feedback]).toContain('скрыто');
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
  expect((await f.close()).code).toBe(2);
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

test('потерянный ответ после записи Git code проверяется чтением без повторной записи',async()=>{
  const f=await ready();
  const patch=f.client.patch.bind(f.client);let lost=false;
  f.client.patch=async(doc,uuid,data)=>{
    await patch(doc,uuid,data);
    if(!lost && Object.hasOwn(data,fields.git)){lost=true;throw Error('lost reply');}
  };
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(2);
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(f.client.writes.filter(w=>Object.hasOwn(w.data,fields.git))).toHaveLength(1);
});


test('повторно принятая авторская редакция сохраняет резерв и UUID, требует новое исполнение и переиспользует одобренные поля', async()=>{
  const f=await ready(); await f.execute({action:'attach-run',wave:1,result:f.run.path});
  f.input().data.qbe5rf0z1gmw9u2ms4='Новая авторская формулировка';
  expect((await f.close()).code).toBe(2);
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


test('одиночное падение с вердиктом без подтверждающей попытки ожидает воспроизведения',async()=>{
  const f=await ready(),run=localRun(f,'failed');
  const review=JSON.parse(readFileSync(f.review,'utf8'));review.rows[0].disposition='product-failure';writeFileSync(f.review,JSON.stringify(review));
  await f.execute({action:'attach-run',wave:1,result:run.path});
  expect((await f.close()).code).toBe(2);
  expect(f.registry().data[fields.git]).toContain(run.sha);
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
test('авторская правка после регистрации откладывает публикацию текущих полей', async () => {
  const f=await ready();
  f.input().data.qbe5rf0z1gmw9u2ms4='Новая редакция после регистрации';
  const out=await f.execute({action:'attach-run',wave:1,result:f.run.path});
  expect(out.code).toBe(2);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.registry().data[fields.git]).toBeUndefined();
});
test('урезанный журнал Runner останавливает close и виден в verify', async () => {
  const f=await ready();

  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  f.client.docs.find(d=>d.parentId===3300)!.markdown='Operation ID: '+f.run.result.operationId;
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect((await f.execute({action:'verify'})).code).toBe(2);
});
test('verify обнаруживает изменённый исход и браузер при прежней дате', async () => {
  const f=await ready();
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  expect((await f.close()).code).toBe(0);
  f.registry().data.h9fp9cgh4vemwic8ta0=false;
  f.registry().data.qa94f4huiq8mw9toztj='Упал';
  expect((await f.execute({action:'verify'})).code).toBe(2);
});
test('новая редакция узнаёт свою корректировку после потери ответа', async () => {
  const f=await ready();
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  f.client.beforeUpdate=(_id,data)=>{
    if (data[fields.status]==='Готово') f.input().data.qbe5rf0z1gmw9u2ms4='Новая редакция одновременно со статусом';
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
  expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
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
  const f=await ready();
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  f.client.lose='3299';
  expect((await f.close()).code).toBe(2);
  const doc=f.client.docs.find(d=>d.parentId===3299)!;
  const operation=doc.markdown.split('\n').find(line=>line.startsWith('Operation ID: '))!;
  doc.markdown=f.uuid+'\n'+f.file+'\n'+f.client.docs.find(d=>d.parentId===3300)!.id+'\n'+operation;
  expect((await f.execute({action:'sync-pending'})).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('публикация переживает потерю ответа и сохраняет исходные файлы Runner побайтово',async()=>{
  const f=await ready(), files=['result.json','report.md','report.html'].map(n=>join(dirname(f.run.path),n));
  const originals=files.map(path=>readFileSync(path));
  f.client.lose='3300';
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(2);
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(files.map(path=>readFileSync(path))).toEqual(originals);
  expect(JSON.parse(readFileSync(join(dirname(f.run.path),'publication.json'),'utf8')).published).toBe(true);
  writeFileSync(files[1],'Подменённый отчёт Runner');
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
});

test('отложенный push использует согласованный SHA, одну ветку и после подтверждения не создаёт новых операций', async()=>{
  const f=await ready();
  const {git,sha}=await fixtureOrigin(f), ref='refs/heads/coverage/web-pc-campaign';
  f.run.result.codeRevision=sha; saveRunResult(dirname(f.run.path),f.run.result);
  const intent=await f.execute({action:'attach-run',wave:1,result:f.run.path,pushSha:sha},true);
  expect(intent.code).toBe(2);
  expect(git('ls-remote','origin',ref)).toBe('');
  const pending=f.state().waves[0].pushes[0];
  expect(pending).toMatchObject({sha,ref});
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(git('ls-remote','origin',ref)).toBe(sha+'\t'+ref);
  expect((await f.execute({action:'sync-pending'})).code).toBe(0);
  expect(f.state().waves[0].pushes).toHaveLength(1);
  expect(f.state().waves[0].pushes[0]).toMatchObject({id:pending.id,confirmed:true,remoteTip:sha});
});

test('изменение файла после регистрации оставляет реестр без новой фактической даты',async()=>{
  const f=await ready();
  writeFileSync(join(f.root,f.file),'// Источник: Juxt, строка '+f.uuid+'\n// другой тест\n');
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(2);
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

test('Runner повторно читает дату и сохраняет результат, который обновился во время проверки владельца', async()=>{
  const f=await ready();
  const epoch='2030-01-01T10:00:00Z';
  let checks=0;
  const result=await f.client.record({id:f.id,uuid:f.registry().id,at:'2026-11-25T03:00:00.000Z',browsers:{chromium:true}}, async()=>{
    if(checks++===0){
      f.registry().data[fields.at]=epoch;
      f.registry().data.qa94f4huiq8mw9toztj='Упал';
      f.registry().data.h9fp9cgh4vemwic8ta0=false;
    }
  });
  expect(result).toBe('newer');
  expect(f.registry().data[fields.at]).toBe(epoch);
  expect(f.registry().data.h9fp9cgh4vemwic8ta0).toBe(false);
});

async function twoRegisteredRows() {
  const f=await fixture(2);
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

test('общий исторический журнал сохраняет оба ID, а конфликты откладывают только спорную строку', async()=>{
  const {f,second,registry,run,path}=await twoRegisteredRows();
  const description=f.client.tables.input.schema.columns.find(c=>c.name==='Описание')!.id;
  f.input().data[description]='author updated first case';
  const attached=await f.execute({action:'attach-run',wave:1,result:run.path});
  expect(attached.code).toBe(2);
  expect(f.client.docs).toHaveLength(1);
  expect(f.client.docs[0].markdown).toContain(f.id);
  expect(f.client.docs[0].markdown).toContain(second);
  expect(registry.data[fields.at]).toBeDefined();
  expect(registry.data[fields.git]).toContain(path);
  expect(f.registry().data[fields.at]).toBeUndefined();
  expect(f.registry().data[fields.git]).toBeUndefined();
  expect(f.state().waves[0].runs[0].deferred[f.id]).toContain('редакц');
  const writes=f.client.writes.length;
  expect((await f.execute({action:'sync-pending'})).code).toBe(2);
  expect(f.client.docs).toHaveLength(1);
  expect(f.client.writes).toHaveLength(writes);
});

test('итог ожидает все журналы, включая Firefox из предыдущего полного запуска', async()=>{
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
  const review=join(f.root,'review.json');
  writeFileSync(review,JSON.stringify({campaignId:'fixture',waveId:1,model:'gpt-6.2-sol',testedSha:complete.sha,specification:'accepted',quality:'accepted',
    rows:f.state().waves[0].rows.map((r:any)=>({sourceUuid:r.sourceUuid,sourceRevision:r.sourceRevision,fileSha256:r.fileSha256,disposition:'automated'}))}));
  const closed=await f.execute({action:'close',wave:1,review});
  expect(closed.code).toBe(2);
  for (const uuid of f.uuids) {
    const row=f.client.tables.input.rows.find(r=>r.id===uuid)!;
    expect(row.data[fields.status]).toBe('В работе');
    expect(row.data[fields.feedback]).not.toContain('docId=6000');
  }
  expect(f.client.docs.filter(d=>d.parentId===3299)).toHaveLength(0);
  fullDoc.markdown=saved;
  f.registry().data.l80kuax8h4nmwic99l4=false;
  expect((await f.execute({action:'close',wave:1,review})).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  f.registry().data.l80kuax8h4nmwic99l4=true;
  expect((await f.execute({action:'close',wave:1,review})).code).toBe(0);
  expect(f.input().data[fields.feedback]).toContain('docId='+fullDoc.id);
});

test('итог ошибки перечитывает журнал первой из двух подтверждающих попыток',async()=>{
  const f=await ready();
  const runs=[localRun(f,'failed'),localRun(f,'failed')];
  const later=runs[1], pair=later.result.tests[f.id].chromium;
  later.result.finishedAt='2026-11-25T04:00:01.000Z';
  pair.attempts[0].startTime='2026-11-25T04:00:00.000Z';
  saveRunResult(dirname(later.path),later.result);
  for (const run of runs) expect((await f.execute({action:'attach-run',wave:1,result:run.path})).code).toBe(0);
  const review=JSON.parse(readFileSync(f.review,'utf8'));
  review.rows[0].disposition='product-failure'; writeFileSync(f.review,JSON.stringify(review));
  const first=f.client.docs.find(d=>d.markdown.includes(runs[0].result.operationId))!;
  const saved=first.markdown;
  first.markdown='Operation ID: '+runs[0].result.operationId;
  expect((await f.close()).code).toBe(2);
  expect(f.input().data[fields.status]).toBe('В работе');
  expect(f.client.docs.filter(d=>d.parentId===3299)).toHaveLength(0);
  first.markdown=saved;
  expect((await f.close()).code).toBe(0);
  expect(f.input().data[fields.feedback]).toContain('docId='+first.id);
  expect(f.input().data[fields.status]).toBe('Ошибка');
});

test('правка журнала во время терминального PATCH восстанавливает только собственный статус',async()=>{
  const f=await ready();
  expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
  const report=f.client.docs[0],saved=report.markdown;
  f.client.beforeUpdate=(_id,data)=>{
    if (data[fields.status]==='Готово') report.markdown='Operation ID: '+f.run.result.operationId;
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
  report.markdown=saved;
  expect((await f.close()).code).toBe(0);
  expect(f.input().data[fields.status]).toBe('Готово');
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
  expect((await f.close()).code).toBe(0);
  expect(f.input().data[fields.feedback]).toContain('firefox');
  expect(f.input().data[fields.feedback]).toContain('docId='+f.client.docs[0].id);
});

for (const moment of ['до отчёта','после проверки дерева','при смене маркера','после отчёта','с потерей ответа'] as const) {
  test('конфликт владельца '+moment+' сохраняет чужую строку и позволяет закрыть соседнюю',async()=>{
    const {f,source,second,registry,run}=await twoRegisteredRows();
    expect((await f.execute({action:'attach-run',wave:1,result:run.path})).code).toBe(0);
    const review=join(f.root,'review.json');
    writeFileSync(review,JSON.stringify({campaignId:'fixture',waveId:1,model:'gpt-6.2-sol',testedSha:run.sha,
      specification:'accepted',quality:'accepted',rows:f.state().waves[0].rows.map((r:{sourceUuid:string;sourceRevision:string;fileSha256:string})=>({
        sourceUuid:r.sourceUuid,sourceRevision:r.sourceRevision,fileSha256:r.fileSha256,disposition:'automated'}))}));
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
    expect(next.data[fields.status]).toBe('Готово');
    expect(next.data[fields.links]).toEqual([{id:registry.id,label:second}]);
    const report=f.client.docs.find(doc=>doc.parentId===3299)!;
    const runner=f.client.docs.find(doc=>doc.parentId===3300)!;
    expect(next.data[fields.feedback]).toContain('docId='+report.id);
    expect(next.data[fields.feedback]).toContain('docId='+runner.id);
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
    expect(f.client.docs).toHaveLength(2);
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
  expect((await f.close()).code).toBe(0);
  expect((await f.execute({action:'verify'})).code).toBe(0);
  for (const [id,value] of formatted) expect(registry[id]).toBe(value);
});

for (const change of ['нет','статус','операция','редакция'] as const) {
  test('потерянный ответ терминальной записи, последующее изменение — '+change,async()=>{
    const f=await ready();
    expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
    const apply=f.client.patch.bind(f.client);
    f.client.patch=async(doc,uuid,data)=>{
      await apply(doc,uuid,data);
      if (uuid===f.uuid && data[fields.status]==='Готово') throw Error('lost terminal PATCH reply');
    };
    expect((await f.close()).code).toBe(2);
    expect(f.input().data[fields.status]).toBe('Готово');
    expect(f.state().waves[0].rows[0].terminal.confirmed).toBe(false);
    f.client.patch=apply;
    const data=f.input().data;
    if (change==='статус') data[fields.status]='Ошибка';
    if (change==='операция') data[fields.feedback]=String(data[fields.feedback]).replace(/op=[\da-f-]+/,'op='+randomUUID());
    if (change==='редакция') data[fields.feedback]=String(data[fields.feedback]).replace(/rev=[\da-f]+/,'rev=0000000000000000');
    const saved=structuredClone(data), writes=f.client.writes.length;
    const synced=await f.execute({action:'sync-pending'});
    expect(synced.code).toBe(change==='нет' ? 0 : 2);
    expect(synced.waves[0].finalized).toBe(change==='нет' ? 1 : 0);
    expect(f.input().data).toEqual(saved);
    expect(f.client.writes).toHaveLength(writes);
    expect(f.client.docs).toHaveLength(2);
  });
}

test('independent review: terminal response lost while a neighboring publication is deferred', async()=>{
  const {f,source,second,run}=await twoRegisteredRows();
  const desc=f.client.tables.input.schema.columns.find(c=>c.name==='Описание')!.id;
  f.input().data[desc]='author updated first case';
  expect((await f.execute({action:'attach-run',wave:1,result:run.path})).code).toBe(2);
  const originalRun=f.state().waves[0].runs[0];
  expect(originalRun.published).toBe(false);
  expect(originalRun.confirmedIds).toContain(second);
  const review=join(f.root,'review.json');
  writeFileSync(review,JSON.stringify({campaignId:'fixture',waveId:1,model:'gpt-6.2-sol',testedSha:run.sha,
    specification:'accepted',quality:'accepted',rows:f.state().waves[0].rows.map((r:{sourceUuid:string;sourceRevision:string;fileSha256:string})=>({
      sourceUuid:r.sourceUuid,sourceRevision:r.sourceRevision,fileSha256:r.fileSha256,disposition:'automated'}))}));
  const apply=f.client.patch.bind(f.client);
  f.client.patch=async(doc,uuid,data)=>{
    await apply(doc,uuid,data);
    if (uuid===source && data[fields.status]==='Готово') throw Error('lost terminal PATCH reply');
  };
  expect((await f.execute({action:'close',wave:1,review})).code).toBe(2);
  const next=f.client.tables.input.rows.find(r=>r.id===source)!;
  expect(next.data[fields.status]).toBe('Готово');
  expect(f.state().waves[0].rows[1].terminal.confirmed).toBe(false);
  f.client.patch=apply;
  const writes=f.client.writes.length;
  const synced=await f.execute({action:'sync-pending'});
  expect(synced.code).toBe(2);
  const syncRun=f.state().waves[0].runs[0];
  expect(syncRun.deferred[second]).toBeUndefined();
  expect(syncRun.confirmedIds).toContain(second);
  expect(synced.waves[0].finalized).toBe(1);
  expect(synced.waves[0].pending.map(r=>r.sourceUuid)).toEqual([f.uuid]);
  expect(f.client.writes).toHaveLength(writes);
  expect(f.client.docs).toHaveLength(2);
});

test('каждый SHA волны сохраняет собственное доказательство GitHub, в том числе для старой ведомости', async () => {
  const { f, second, run, path } = await twoRegisteredRows();
  const sha1 = run.sha, sha2 = 'b'.repeat(40);
  const receipt = (sha: string, id: string, file: string) => {
    const folder = join(f.directory, 'github-proofs', sha);
    mkdirSync(folder, { recursive: true });
    const path = join(folder, 'manifest.json');
    const doc = { url: 'https://github.com/tivan-test/R7-Autotests4.0/blob/' + sha + '/' + file,
      httpStatus: 200, contentBase64: readFileSync(join(f.root, file)).toString('base64') };
    writeFileSync(join(folder, id + '.json'), JSON.stringify(doc));
    return { path, id, doc };
  };
  const a = receipt(sha1, f.id, f.file), b = receipt(sha1, second, path), c = receipt(sha2, f.id, f.file);
  writeFileSync(a.path, JSON.stringify({ files: { [a.id]: a.id + '.json', [b.id]: b.id + '.json' } }));
  writeFileSync(c.path, JSON.stringify({ files: { [c.id]: c.id + '.json' } }));
  const execute = (req: Request) => coordinate({ root: f.root, directory: f.directory, campaignId: 'fixture', client: f.client,
    gitFile: async (sha, file, digest, proof) => {
      const url = 'https://github.com/tivan-test/R7-Autotests4.0/blob/' + sha + '/' + file;
      if (proof) {
        const doc = JSON.parse(readFileSync(proof, 'utf8'));
        if (doc.url !== url || doc.httpStatus !== 200 || new Bun.CryptoHasher('sha256').update(Buffer.from(doc.contentBase64, 'base64')).digest('hex') !== digest)
          throw Error('Страница GitHub не подтверждена.');
      }
      return url;
    } }, req);
  expect((await execute({ action: 'attach-run', wave: 1, result: run.path, proof: a.path })).code).toBe(0);
  const later = localRun(f);
  later.result.codeRevision = sha2;
  later.result.finishedAt = '2026-11-25T04:00:01.000Z';
  later.result.tests[f.id].chromium.attempts[0].startTime = '2026-11-25T04:00:00.000Z';
  saveRunResult(dirname(later.path), later.result);
  expect((await execute({ action: 'attach-run', wave: 1, result: later.path, proof: c.path })).code).toBe(0);
  expect(f.state().waves[0].proofs).toEqual({ [sha1]: a.path, [sha2]: c.path });
  const legacy = f.state();
  delete legacy.waves[0].proofs;
  legacy.waves[0].proof = c.path;
  writeFileSync(join(f.directory, 'waves.json'), JSON.stringify(legacy));
  expect((await execute({ action: 'sync-pending' })).code).toBe(0);
  writeFileSync(join(dirname(a.path), b.id + '.json'), JSON.stringify({ ...b.doc, url: b.doc.url.replace(sha1, sha2) }));
  expect((await execute({ action: 'sync-pending' })).code).toBe(2);
  expect(f.state().waves[0].runs[0].gitPending[second]).toContain('Страница GitHub не подтверждена');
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
    const f=await ready();
    expect((await f.execute({action:'attach-run',wave:1,result:f.run.path})).code).toBe(0);
    const apply=f.client.patch.bind(f.client);
    f.client.patch=async(doc,uuid,data)=>{
      await apply(doc,uuid,data);
      if (uuid===f.uuid && data[fields.status]==='Готово') {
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
