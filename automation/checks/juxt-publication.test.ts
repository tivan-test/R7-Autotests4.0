import { readNativeMarkdown, type NativeNode } from './native-journal-fixture';
import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JuxtAccessDenied } from '../runner/juxt';
import { journalDocument, initialDiffReadback } from '../runner/journal-document';
import { RunJuxt, sameReport } from '../runner/juxt-run';
import { expectedReportBodies, journalBody, publishSaved, readPublication } from '../runner/publish-run';
import { saveRunResult, type RunResult } from '../runner/run-result';
import manifest from '../catalog/web-pc.json';

test('Juxt оформляет голый URL как ссылку с тем же адресом и текстом', () => {
  const url='https://teamtest.r7-office.ru:3446';
  const expected='Контур: '+url+'.\nfirefox — не запускался.';
  const readback='Контур: [https://teamtest.r7-office.ru:3446](https://teamtest.r7-office.ru:3446).\nfirefox — не запускался.';
  expect(sameReport(readback,expected)).toBe(true);
  const journal='https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3422';
  expect(sameReport('Прогон ['+journal+']('+journal+')','Прогон '+journal)).toBe(true);
  for (const changed of [
    readback.replace(']('+url+')',']('+url+'/other)'),
    readback.replace('['+url+']','[Контур]'),
    readback.replace('['+url+']','!['+url+']'),
    readback.replace('firefox — не запускался.',''),
  ]) expect(sameReport(changed,expected)).toBe(false);
});

const operationId = '11694211-87a2-4ecb-8709-75e55d51e303';
const start = '2026-11-25T10:11:12.000Z';
const status = 'qa94f4huiq8mw9toztj', at = 'bs7lyrjmz0mmw9tpbvj', chrome = 'h9fp9cgh4vemwic8ta0', idField = 'fy4l1j3kzmmw9tn5l8';
type Args = Record<string, unknown>;

class Fixture extends RunJuxt {
  docs: { id: number; name: string; type: string; parentId: number; markdown: string }[] = [];
  table = manifest.tests.map(t => ({ id: t.registryRowId, data: { [idField]: t.id } as Args }));
  writes: string[] = [];
  failAt = '';
  loseCreateReply = false;
  denyCreation = false;
  publicReport = false;
  imageWrites = 0;
  dropImages = false;
  constructor() { super('fixture'); }
  protected async requestTool<T>(tool: string, args: Args): Promise<T> {
    if (tool === 'doc_tree') {
      expect(args.rootDocumentId).toBe(3300);
      return { nodes: this.docs } as T;
    }
    if (tool === 'doc_get') return { ...this.docs.find(d => d.id === args.documentId), isPublished: this.publicReport,
      portalExposed: false, publicUrl: null } as T;
    if (tool === 'doc_upsert' && args.documentId) {
      const doc = this.docs.find(d => d.id === args.documentId)!;
      expect(args.format).toBe('pmjson');
      const body = JSON.parse(String(args.body));
      expect(body.type).toBe('doc');
      expect(body.content.some((node: { type: string }) => node.type === 'bulletList')).toBe(true);
      expect(String(args.body)).toContain('Received: hidden');
      if (!this.dropImages) doc.markdown = readNativeMarkdown(body);
      this.imageWrites++;
      return { documentId: doc.id } as T;
    }
    if (tool === 'doc_upsert') {
      expect(args.parentId).toBe(3300);
      expect(args.format).toBe('pmjson');
      if (this.denyCreation) throw new JuxtAccessDenied('no access');
      this.docs.push({ id: 11, name: String(args.name), parentId: 3300, type: 'document', markdown: readNativeMarkdown(JSON.parse(String(args.body))) });
      if (this.loseCreateReply) throw Error('lost response');
      return { documentId: 11 } as T;
    }
    if (tool === 'doc_get_content') return this.docs.find(d => d.id === args.documentId) as T;
    expect(args.documentId).toBe(3282);
    if (tool === 'datatable_get_schema') {
      const columns = [[idField, 'ID', 'text'], [status, 'Фактический прогон', 'select'], [at, 'Последняя проверка', 'datetime'],
        [chrome, 'Chrome', 'boolean'], ['l80kuax8h4nmwic99l4', 'Firefox', 'boolean'], ['zbh9mbaoyskmwic9xhn', 'Safari', 'boolean'],
        ['or803vmrspmwic9023', 'Edge', 'boolean']].map(([id, name, type]) => ({ id, name, type }));
      return { columns } as T;
    }
    if (tool === 'datatable_get_rows') return { rows: this.table } as T;
    expect(tool).toBe('datatable_update_row');
    const row = this.table.find(r => r.id === args.rowId)!;
    if (row.data[idField] === this.failAt) throw Error('write unavailable');
    expect(this.docs).toHaveLength(1);
    expect(Object.keys(args.data as Args).sort()).toEqual([at, chrome, status].sort());
    Object.assign(row.data, args.data);
    this.writes.push(String(row.data[idField]));
    return { ok: true } as T;
  }
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'r7-publication-'));
  const dir = join(root, 'run_' + operationId);
  mkdirSync(dir);
  const result: RunResult = {
    operationId, finished: true, codeRevision: null, docId: 0, journal: '', published: false, startedAt: start,
    finishedAt: start, stand: null, setupId: 'SM-0000', browsers: ['chromium'], expectedProductIds: [], expected: [],
    executedProductIds: [], exitCode: 1, playwrightExitCode: 1, signal: null, outcome: 'failed', diagnostics: [],
    registry: { uncheckedIds: [] }, tests: {}, unmatchedTests: [],
  };
  for (const [i, item] of manifest.tests.slice(0, 4).entries()) {
    const state = (['passed', 'passed', 'failed', 'blocked'] as const)[i];
    const project = i ? 'chromium' : 'setup';
    const file = item.file.replace('tests/web-pc/', '');
    if (i) {
      result.expectedProductIds.push(item.id); result.expected.push({ id: item.id, project, file });
      if (state !== 'blocked') result.executedProductIds.push(item.id);
    }
    result.tests[item.id] = { [project]: { role: i ? 'product' : 'setup', file, title: item.id + ' Fixture', status: state,
      passed: state === 'passed', flaky: false, retryCount: 0, ms: 125, step: '', error: '', shots: [], registryRowId: item.registryRowId,
      attempts: state === 'blocked' ? [] : [{ number: 1, startTime: start, ms: 125, status: state, step: '1. Проверить кнопку',
        error: state === 'failed' ? 'Expected: visible\nReceived: hidden' : '', cleanupErrors: [], artifacts: [] }] } };
  }
  saveRunResult(dir,result);
  const read = () => {
    const saved=JSON.parse(readFileSync(join(dir,'result.json'),'utf8'));
    return {...saved,...readPublication(dir,saved)};
  };
  return { dir, client: new Fixture(), read, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/cWQAAAAASUVORK5CYII=';

test('new local and Juxt reports use the actual completed period, including failed runs', async () => {
  const f = fixture();
  try {
    const result = JSON.parse(readFileSync(join(f.dir, 'result.json'), 'utf8')) as RunResult;
    result.finishedAt = '2026-11-25T11:12:34.000Z';
    saveRunResult(f.dir, result);
    expect(readFileSync(join(f.dir, 'report.md'), 'utf8').split('\n')[0]).toBe('# 25.11.2026 13:11-14:12');
    expect(readFileSync(join(f.dir, 'report.html'), 'utf8')).toContain('<title>25.11.2026 13:11-14:12</title>');
    await publishSaved(f.dir, f.client);
    expect(f.client.docs.map(doc => doc.name)).toEqual(['25.11.2026 13:11-14:12']);
    await publishSaved(f.dir, f.client);
    expect(f.client.docs).toHaveLength(1);
  } finally { f.cleanup(); }
});

test('resuming a previously named journal leaves its name and content unchanged', async () => {
  const f = fixture();
  try {
    const result = JSON.parse(readFileSync(join(f.dir, 'result.json'), 'utf8')) as RunResult;
    const doc = { id: 11, name: '25.11.2026 13:11', parentId: 3300, type: 'document', markdown: journalBody(result) };
    f.client.docs.push(doc);
    const saved = structuredClone(doc);
    await publishSaved(f.dir, f.client);
    await publishSaved(f.dir, f.client);
    expect(f.client.docs).toEqual([saved]);
    expect(f.client.imageWrites).toBe(0);
  } finally { f.cleanup(); }
});

test('one operation under both old and new names is ambiguous, not an excuse to create another document', async () => {
  const f = fixture();
  try {
    const result = JSON.parse(readFileSync(join(f.dir, 'result.json'), 'utf8')) as RunResult;
    for (const [i, name] of ['25.11.2026 13:11', '25.11.2026 13:11-13:11'].entries())
      f.client.docs.push({ id: 11 + i, name, parentId: 3300, type: 'document', markdown: journalBody(result) });
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('несколько отчётов операции');
    expect(f.client.docs).toHaveLength(2);
    expect(f.client.imageWrites).toBe(0);
  } finally { f.cleanup(); }
});

test('published attempts retain redacted cleanup failures beside the primary failure', () => {
  const f = fixture();
  const old = process.env.R7_USER1_PASSWORD;
  process.env.R7_USER1_PASSWORD = 'private-cleanup-secret';
  try {
    const result = JSON.parse(readFileSync(join(f.dir, 'result.json'), 'utf8')) as RunResult;
    result.tests['SM-0002'].chromium.attempts[0].cleanupErrors = ['Could not remove own object: private-cleanup-secret'];
    const body = readNativeMarkdown(JSON.parse(journalDocument(journalBody(result))));
    expect(body).toContain('Received: hidden');
    expect(body).toContain('Ошибка очистки: Could not remove own object: ***');
    expect(body).not.toContain('private-cleanup-secret');
  } finally {
    if (old === undefined) delete process.env.R7_USER1_PASSWORD; else process.env.R7_USER1_PASSWORD = old;
    f.cleanup();
  }
});

test('native PNG width follows its intrinsic size without exceeding its container', () => {
  const sizes = [[1, 1], [720, 620], [1280, 720]];
  for (const [width, height] of sizes) {
    const png = Buffer.from(tinyPng, 'base64');
    png.writeUInt32BE(width, 16); png.writeUInt32BE(height, 20);
    const doc = JSON.parse(journalDocument('![failure](data:image/png;base64,' + png.toString('base64') + ')'));
    const image = doc.content[0];
    expect(image.attrs.width).toBe(`min(100%, ${width}px)`);
    expect(image.attrs.src).toEndWith(png.toString('base64'));
  }
});

test('preparation failures publish their own PNG and pending time without inventing a test attempt', async () => {
  const f = fixture();
  try {
    const file = join(f.dir, 'result.json');
    const result = JSON.parse(readFileSync(file, 'utf8')) as RunResult;
    Object.assign(result, { preparation: [
      {role:'П3',step:'5. Войти',message:'POST /api/v2/auth/login HTTP 500',screenshot:'attachments/preparation-1.png'},
      {role:'RG-0179',step:'Ожидание',message:'Ссылка ещё действует',readyAfter:'2026-11-25T15:00:00.000Z'},
    ] });
    mkdirSync(join(f.dir, 'attachments'));
    writeFileSync(join(f.dir, 'attachments/preparation-1.png'), Buffer.from(tinyPng, 'base64'));
    writeFileSync(file, JSON.stringify(result));
    await publishSaved(f.dir, f.client);
    const markdown = f.client.docs[0].markdown;
    expect(markdown).toContain('П3');
    expect(markdown).toContain('POST /api/v2/auth/login HTTP 500');
    expect(markdown).toContain('2026-11-25T15:00:00.000Z');
    expect(markdown).toContain('![Подготовка П3](data:image/png;base64,' + tinyPng + ')');
    expect(f.read().tests['SM-0003'].chromium.attempts).toEqual([]);
    expect(f.client.writes).not.toContain('SM-0003');
  } finally { f.cleanup(); }
});

test('resume upgrades an exact historical cleanup-free journal but refuses a changed one', async () => {
  for (const screenshots of [false, true]) for (const guarded of [false, true]) for (const imported of [false, true]) {
    const f = fixture();
    try {
      if (screenshots) addScreenshot(f.dir);
      const file = join(f.dir, 'result.json');
      const result = JSON.parse(readFileSync(file, 'utf8')) as RunResult;
      if (imported) result.tests['SM-0002'].chromium.attempts[0].error += '\n- Expected  - 1\n+ Received  + 1\n\n- before\n+ after';
      result.tests['SM-0002'].chromium.attempts[0].cleanupErrors = ['Own object still present'];
      writeFileSync(file, JSON.stringify(result));
      const oldResult = structuredClone(result);
      oldResult.tests['SM-0002'].chromium.attempts[0].cleanupErrors = [];
      const oldBody = expectedReportBodies(f.dir, oldResult, true)[0];
      const oldMarkdown = imported ? initialDiffReadback(journalBody(oldResult, undefined, false, true))! :
        readNativeMarkdown(JSON.parse(journalDocument(oldBody)));
      const doc = {id:11,name:'25.11.2026 13:11',parentId:3300,type:'document',markdown:oldMarkdown};
      f.client.docs.push(doc);
      doc.markdown = oldMarkdown.replace('Received: hidden', 'Received: changed');
      const publish = () => publishSaved(f.dir, f.client, guarded ? async () => {} : undefined);
      await expect(publish()).rejects.toThrow();
      expect(doc.markdown).toContain('Received: changed');
      doc.markdown = oldMarkdown;
      await publish();
      expect(doc.markdown).toContain('Ошибка очистки: Own object still present');
      expect(f.client.docs).toHaveLength(1);
      await publish();
      expect(f.client.imageWrites).toBe(1);
    } finally { f.cleanup(); }
  }
});

function addScreenshot(dir: string) {
  const f = join(dir, 'result.json');
  const result: RunResult = JSON.parse(readFileSync(f, 'utf8'));
  const test = result.tests['SM-0002'].chromium;
  const shot = 'attachments/3-1-1.png';
  mkdirSync(join(dir, 'attachments'));
  writeFileSync(join(dir, shot), Buffer.from(tinyPng, 'base64'));
  test.shots.push(shot);
  test.attempts[0].artifacts.push(shot);
  writeFileSync(f, JSON.stringify(result));
  return join(dir, shot);
}

test('native journal keeps each paragraph of a Playwright diff list item', () => {
  const diff = '- Expected - 1\n+ Received + 1\n\n  Object {\n    active: true,\n-   visible: true,\n+   visible: false,\n  }';
  const doc: NativeNode = JSON.parse(journalDocument(diff));
  const looseItem = doc.content![1].content![0];
  expect(looseItem.content?.map(node => node.type)).toEqual(['paragraph', 'paragraph']);
  expect(sameReport(readNativeMarkdown(doc), diff)).toBe(true);
});

test('PNG completion accepts Juxt serialization of a literal HTML locator error', async () => {
  const client = new Fixture();
  const url = 'https://stand.invalid/contacts';
  const text = [
    '- RG-0116 · chromium — упал.',
    '',
    'Received: hidden',
    '',
    'Ошибка очистки: strict mode violation',
    '1) &lt;a href="' + url + '"&gt;' + url + '&lt;/a&gt; aka `locatorA()`',
    '',
    'Call log:',
    '  - Expect button to be visible',
    '  - waiting for button',
    '',
    'Operation ID: ' + operationId,
  ].join('\n');
  const image = '![Попытка](data:image/png;base64,' + tinyPng + ')';
  const illustrated = text.replace('Operation ID:', image + '\n\nOperation ID:');
  const body = journalDocument(illustrated);
  const native = readNativeMarkdown(JSON.parse(journalDocument(text)));
  expect(native).toContain('<a href="' + url + '">' + url + '</a>');
  const doc = { id: 11, name: 'fixture', parentId: 3300, type: 'document', markdown: native };
  client.docs.push(doc);
  const complete = () => client.completeReportImages(11, operationId, text, illustrated, body);
  for (const [from, to] of [
    ['упал', 'прошёл'], ['RG-0116', 'RG-0118'], ['waiting for button', 'waiting for form'],
    [url, url + '/other'], ['locatorA()', 'locatorB()'],
  ]) {
    expect(native).toContain(from);
    doc.markdown = native.replace(from, to);
    await expect(complete()).rejects.toThrow('Текст журнала изменился');
  }
  expect(client.imageWrites).toBe(0);
  doc.markdown = native;
  await complete();
  expect(doc.markdown).toContain(image);
  doc.markdown = doc.markdown.replace(tinyPng, 'AAAA');
  await expect(complete()).rejects.toThrow('Текст журнала изменился');
  expect(client.imageWrites).toBe(1);
});

test('attachment completion accepts the Juxt Markdown round trip and verifies the entire illustrated report', async () => {
  const url = 'https://example.test';
  const text = `Контур: ${url}.\n\n- Expected: visible\n+ Received: hidden\n\nСкриншоты: 2.\n\nOperation ID: ${operationId}`;
  const roundTrip = (value: string) => value.replace(url, `[${url}](${url})`).replace('\n+ Received:', '\n\n- Received:');
  const first = `![attempt 1](data:image/png;base64,${tinyPng})`;
  const second = `![attempt 2](data:image/png;base64,${tinyPng})`;
  const illustrated = text.replace('Скриншоты: 2.', `${first}\n\n${second}`);
  const altered = [
    (s: string) => s.replace('hidden', 'visible'),
    (s: string) => s.replace(`](${url})`, `](${url}/other)`),
    (s: string) => s.replace(`[${url}]`, '[другой контур]'),
    (s: string) => s.replace(`[${url}]`, `![${url}]`),
    (s: string) => s + '\n\n![лишнее](https://example.test/other.png)',
  ];
  const wrongImages = [
    (s: string) => s.replace(tinyPng, 'AAAA'),
    (s: string) => s.replace(first, ''),
    (s: string) => s.replace(second, first),
    (s: string) => s.replace(`${first}\n\n${second}`, `${second}\n\n${first}`),
  ];
  const client = new class extends RunJuxt {
    readonly privateDoc = { parentId: 3300, type: 'document', isPublished: false, portalExposed: false, publicUrl: null as string | null };
    meta = this.privateDoc;
    current = '';
    after = '';
    writes = 0;
    protected async requestTool<T>(tool: string): Promise<T> {
      if (tool === 'doc_get') return this.meta as T;
      if (tool === 'doc_get_content') return { markdown: this.current } as T;
      expect(tool).toBe('doc_upsert');
      this.writes++;
      this.current = this.after;
      return { documentId: 11 } as T;
    }
  }('fixture');
  const complete = () => client.completeReportImages(11, operationId, text, illustrated, 'native body');
  client.current = roundTrip(text);
  for (const changes of [{ isPublished: true }, { portalExposed: true }, { publicUrl: url }, { parentId: 17 }, { type: 'folder' }]) {
    client.meta = { ...client.privateDoc, ...changes };
    await expect(complete()).rejects.toThrow('закрытый документ');
  }
  client.meta = client.privateDoc;
  client.current = text.replace(operationId, 'other-operation');
  await expect(complete()).rejects.toThrow('другому прогону');
  for (const change of altered) {
    client.current = change(roundTrip(text));
    await expect(complete()).rejects.toThrow('Текст журнала изменился');
  }
  for (const change of [...altered, ...wrongImages]) {
    client.current = change(roundTrip(illustrated));
    await expect(complete()).rejects.toThrow('Текст журнала изменился');
  }
  expect(client.writes).toBe(0);
  for (const change of [...altered, ...wrongImages]) {
    client.current = roundTrip(text);
    client.after = change(roundTrip(illustrated));
    await expect(complete()).rejects.toThrow('не подтвердил');
  }
  client.current = roundTrip(text);
  client.after = roundTrip(illustrated);
  await complete();
  const writes = client.writes;
  await complete();
  expect(client.writes).toBe(writes);
});

test('resume adds a saved PNG to its failed attempt and verifies it without duplicating the report or result', async () => {
  const f = fixture();
  try {
    addScreenshot(f.dir);
    const result = f.read() as RunResult;
    const failed = result.tests['SM-0002'].chromium;
    const retryShot = 'attachments/3-2-1.png';
    writeFileSync(join(f.dir, retryShot), Buffer.from(tinyPng, 'base64'));
    failed.shots.push(retryShot);
    failed.attempts.push({ ...failed.attempts[0], number: 2, artifacts: [retryShot] });
    writeFileSync(join(f.dir, 'result.json'), JSON.stringify(result));
    f.client.dropImages = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('не подтвердил изображения');
    expect(f.read().published).toBe(false);
    expect(f.client.writes).toHaveLength(0);
    f.client.dropImages = false;
    await publishSaved(f.dir, f.client);
    await publishSaved(f.dir, f.client);
    expect(f.client.docs).toHaveLength(1);
    expect(f.client.imageWrites).toBe(2);
    const markdown = f.client.docs[0].markdown;
    expect(markdown).toContain('Received: hidden');
    expect(markdown).toContain('![SM-0002 · chromium · попытка 1](data:image/png;base64,' + tinyPng + ')');
    expect(markdown.match(/data:image\/png;base64,/g)).toHaveLength(1);
    expect(markdown).toContain('Повтор снимка №1 (SM-0002 · chromium · попытка 1): байты PNG совпадают.');
    expect(f.read().published).toBe(true);
  } finally { f.cleanup(); }
});

test('journal deduplicates exact PNGs across artifacts, retries, cases and preparation without losing context', () => {
  const f = fixture();
  try {
    const result = f.read() as RunResult;
    const failed = result.tests['SM-0002'].chromium;
    failed.attempts[0].artifacts = ['a', 'b', 'different'];
    failed.attempts.push({ ...failed.attempts[0], number: 2, artifacts: ['c'] });
    result.tests['SM-0003'].chromium = { ...failed, title: 'SM-0003 Fixture', attempts: [{ ...failed.attempts[0], artifacts: ['d'] }] };
    result.preparation = [{ role: 'П2', step: 'Войти', message: 'Ошибка', screenshot: 'prep' }];
    const image = 'data:image/png;base64,' + tinyPng;
    const images = new Map(['a', 'b', 'c', 'd', 'prep'].map(file => [file, image]));
    images.set('different', image + 'AA');
    const body = journalBody(result, images);
    expect(body.match(/!\[/g)).toHaveLength(2);
    expect(body.match(/Повтор снимка №1/g)).toHaveLength(4);
    expect(body).toContain('**Попытка 2:**');
    expect(body).toContain('### SM-0003 Fixture');
    expect(body).toContain('### Подготовка П2');
    expect(body).toContain('Received: hidden');
    expect(body).toContain(image + 'AA');
  } finally { f.cleanup(); }
});

for (const guarded of [false, true]) test(`resume migrates an exact old repeated-PNG journal once, rejects edits, preserves saved facts (guarded=${guarded})`, async () => {
  const f = fixture();
  try {
    addScreenshot(f.dir);
    const result = f.read() as RunResult;
    const original = 'attachments/3-1-1.png', copy = 'attachments/3-1-2.png';
    writeFileSync(join(f.dir, copy), Buffer.from(tinyPng, 'base64'));
    const failed = result.tests['SM-0002'].chromium;
    failed.shots.push(copy); failed.attempts[0].artifacts.push(copy);
    writeFileSync(join(f.dir, 'result.json'), JSON.stringify(result));
    const images = new Map([original, copy].map(file => [file, 'data:image/png;base64,' + tinyPng]));
    const old = journalBody(result, images, false, false, false, true);
    // Published historical runs remain valid for the campaign's read-only audit.
    expect(expectedReportBodies(f.dir, result, true)).toContain(old);
    expect(expectedReportBodies(f.dir, result, true)).not.toContain(journalBody(result));
    await publishSaved(f.dir, f.client);
    const doc = f.client.docs[0];
    const saved = ['result.json', 'report.md', 'report.html', original, copy].map(file => readFileSync(join(f.dir, file)));
    const run = () => publishSaved(f.dir, f.client, guarded ? async () => {} : undefined);
    for (const changed of [old.replace('Received: hidden', 'Received: visible'), old.replace(tinyPng, tinyPng + 'AA')]) {
      doc.markdown = changed;
      const writes = f.client.imageWrites;
      let error: unknown; try { await run(); } catch (e) { error = e; }
      expect(error).toBeInstanceOf(Error);
      expect(f.client.imageWrites).toBe(writes);
      expect(doc.markdown).toBe(changed);
    }
    doc.markdown = old;
    const writes = f.client.imageWrites;
    await run(); await run();
    expect(f.client.imageWrites).toBe(writes + 1);
    expect(doc.markdown.match(/data:image\/png;base64,/g)).toHaveLength(1);
    expect(doc.markdown).toContain('Повтор снимка №1');
    expect(f.client.docs).toHaveLength(1);
    expect(['result.json', 'report.md', 'report.html', original, copy].map(file => readFileSync(join(f.dir, file)))).toEqual(saved);
  } finally { f.cleanup(); }
});

test('public documents and symlinked artifacts do not receive private PNG bytes', async () => {
  const f = fixture();
  try {
    const shot = addScreenshot(f.dir);
    f.client.publicReport = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('закрытый документ');
    expect(f.client.imageWrites).toBe(0);
    f.client.publicReport = false;
    rmSync(shot);
    symlinkSync(join(f.dir, 'result.json'), shot);
    await publishSaved(f.dir, f.client);
    expect(f.client.imageWrites).toBe(0);
    expect(f.client.docs[0].markdown).not.toContain('data:image');
  } finally { f.cleanup(); }
});

test('resume preserves edits to the existing journal', async () => {
  const f = fixture();
  try {
    addScreenshot(f.dir);
    f.client.dropImages = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('не подтвердил изображения');
    const doc = f.client.docs[0];
    doc.markdown = doc.markdown.replace('Fixture', '_Fixture_');
    f.client.dropImages = false;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('Изменилось содержимое журнала Runner');
    expect(doc.markdown).toContain('_Fixture_');
    expect(f.client.imageWrites).toBe(1);
  } finally { f.cleanup(); }
});

test('historical replay creates one journal and leaves every existing registry value intact', async () => {
  const f = fixture();
  try {
    f.client.table[2].data[chrome] = true;
    const original = structuredClone(f.client.table);
    await publishSaved(f.dir, f.client);
    expect(await publishSaved(f.dir, f.client)).toMatchObject({ historical: true, confirmed: 0 });
    expect(f.read().published).toBe(true);
    expect(f.client.docs).toHaveLength(1);
    expect(f.client.docs[0].markdown).toContain('Received: hidden');
    expect(f.client.docs[0].markdown).toContain('Исторический журнал');
    expect(f.client.writes).toEqual([]);
    expect(f.client.table).toEqual(original);
  } finally { f.cleanup(); }
});

test('lost create response is reconciled, and older attempts preserve newer registry results', async () => {
  const f = fixture();
  try {
    f.client.loseCreateReply = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('lost response');
    f.client.table[1].data[at] = '2026-11-26T10:00:00Z';
    const preserved = structuredClone(f.client.table);
    const restored = await publishSaved(f.dir, f.client);
    expect(restored).toMatchObject({ historical: true, confirmed: 0 });
    expect(f.client.docs).toHaveLength(1);
    expect(f.client.writes).toEqual([]);
    expect(f.client.table).toEqual(preserved);
  } finally { f.cleanup(); }
});

test('a changed UUID cannot receive the result of a different test', async () => {
  const f = fixture();
  try {
    f.client.table[0].id = operationId;
    const preserved = structuredClone(f.client.table);
    await publishSaved(f.dir, f.client);
    expect(f.client.writes).toEqual([]);
    expect(f.read().published).toBe(true);
    expect(f.client.table).toEqual(preserved);
  } finally { f.cleanup(); }
});

test('a refused creation can be retried after permissions are restored', async () => {
  const f = fixture();
  try {
    f.client.denyCreation = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('no access');
    expect(f.client.docs).toHaveLength(0);
    f.client.denyCreation = false;
    await publishSaved(f.dir, f.client);
    expect(f.client.docs).toHaveLength(1);
    expect(f.read().published).toBe(true);
  } finally { f.cleanup(); }
});

test('resume attaches screenshots to an existing report created by the previous Runner template', async () => {
  const f=fixture();
  try {
    addScreenshot(f.dir);
    f.client.dropImages=true;
    await expect(publishSaved(f.dir,f.client)).rejects.toThrow('не подтвердил изображения');
    const doc=f.client.docs[0];
    doc.markdown=doc.markdown.replace(/\nЗапрошенные ID:[\s\S]*?webkit — не запускался\.\n?/,'\n');
    doc.markdown=doc.markdown.replace(/^.* — не запускался\.$\n?/gm,'').replaceAll(', не запускался','');
    doc.markdown=doc.markdown.replace(/\n{3,}/g,'\n\n');
    f.client.dropImages=false;
    await publishSaved(f.dir,f.client);
    expect(f.client.docs).toHaveLength(1);
    expect(doc.markdown).toContain('data:image/png;base64,');
  } finally { f.cleanup(); }
});

test('resume verifies an exact legacy imported diff without images or cleanup', async () => {
  const f = fixture();
  try {
    const path = join(f.dir,'result.json');
    const result = JSON.parse(readFileSync(path,'utf8')) as RunResult;
    result.tests['SM-0002'].chromium.attempts[0].error = 'Fixture comparison\n- Expected  - 1\n+ Received  + 3';
    writeFileSync(path,JSON.stringify(result));
    await publishSaved(f.dir,f.client);
    const imported = initialDiffReadback(journalBody(result,undefined,false,true))!;
    const files = ['result.json','report.md','publication.json'];
    const before = files.map(file => readFileSync(join(f.dir,file)));
    const doc = f.client.docs[0];
    doc.markdown = imported;
    expect(await publishSaved(f.dir,f.client)).toMatchObject({historical:true,confirmed:0});
    expect(doc.markdown).toBe(imported);
    expect(f.client.docs).toHaveLength(1);
    expect(f.client.imageWrites).toBe(0);
    expect(files.map(file => readFileSync(join(f.dir,file)))).toEqual(before);
    doc.markdown = imported.replace('Received  + 3','Received  + 7');
    await expect(publishSaved(f.dir,f.client)).rejects.toThrow('Изменилось содержимое');
  } finally { f.cleanup(); }
});

test('Juxt returns Markdown escapes inside ordinary report identifiers as text in plain and illustrated journals', () => {
  const label = 'TEST\\_Анонс\\_38';
  const literal = 'TEST\\\\\\_файл';
  const url = 'https://runner.test/facts_a?test=3';
  const caption = label + ', ' + literal + ' — ошибка. ' + url;
  const observed = 'TEST_Анонс_38, TEST\\_файл — ошибка. ' + url;
  const image = '![Сбой](data:image/png;base64,' + tinyPng + ')';
  const plain = '## Результат\n\n' + caption;
  const illustrated = plain + '\n\n' + image;
  expect(sameReport('## Результат\n\n' + observed, plain)).toBe(true);
  const native = readNativeMarkdown(JSON.parse(journalDocument(illustrated)));
  expect(native).toContain(observed);
  expect(sameReport(native, illustrated)).toBe(true);
  for (const changed of [
    native.replace('TEST\\_файл', 'TEST_файл'),
    native.replace('Анонс_38', 'Анонс_39'),
    native.replace('ошибка', 'успех'),
    native.replace(url, 'https://runner.test/facts\\_a?test=3'),
    native.replace(url, url + '0'),
    native.replace(tinyPng, 'AAA'),
  ]) expect(sameReport(changed, illustrated)).toBe(false);
  expect(sameReport('TEST_файл', 'TEST\\\\\\_файл')).toBe(false);
  expect(sameReport('TEST\\_файл', 'TEST_файл')).toBe(false);
  expect(sameReport('https://runner.test/TEST_файл', 'https://runner.test/TEST\\_файл')).toBe(false);
  expect(sameReport('[ссылка](/TEST_файл)', '[ссылка](/TEST\\_файл)')).toBe(false);
  expect(sameReport('`TEST_файл`', '`TEST\\_файл`')).toBe(false);
});

test('journal producer preserves native literal backslashes before underscores in plain and illustrated reports', () => {
  const f = fixture();
  try {
    addScreenshot(f.dir);
    const result: RunResult = JSON.parse(readFileSync(join(f.dir, 'result.json'), 'utf8'));
    const slash = '\\';
    const facts = [0, 1, 2, 3].map(n => 'TEST' + slash.repeat(n) + '_Файл' + n);
    result.diagnostics = [facts.join(', ') + ' C:' + slash + 'тест'];
    const [plain, illustrated] = expectedReportBodies(f.dir, result);
    for (const markdown of [plain, illustrated]) {
      const native = readNativeMarkdown(JSON.parse(journalDocument(markdown)));
      expect(native).toContain('C:' + slash + 'тест');
      expect(sameReport(native.replace('C:' + slash, 'C:'), markdown)).toBe(false);
      for (const [n, fact] of facts.entries()) {
        expect(native).toContain(fact);
        if (n) expect(sameReport(native.replace(fact, 'TEST' + slash.repeat(n - 1) + '_Файл' + n), markdown)).toBe(false);
      }
      expect(sameReport(native, markdown)).toBe(true);
    }
  } finally { f.cleanup(); }
});

test('large inline PNG does not interrupt verification of text following the image', () => {
  const image = '![Сбой](data:image/png;base64,' + 'A'.repeat(2 * 1024 * 1024) + ')';
  const report = image + '\n\nTEST\\_Итог';
  const actual = readNativeMarkdown(JSON.parse(journalDocument(report)));
  expect(sameReport(actual, report)).toBe(true);
  expect(sameReport(actual.replace('TEST_Итог', 'TEST_Другой'), report)).toBe(false);
});

test('native text-stage readback retains redactions, selectors and literal escapes before completing PNGs', () => {
  const f = fixture();
  try {
    addScreenshot(f.dir);
    const path = join(f.dir,'result.json');
    const run = JSON.parse(readFileSync(path,'utf8'));
    const literals = ['***', '<input> => [aria-readonly]', '.settings-list__edit-button', '&lt;literal&gt;', String.raw`C:\work\[x]` + '\\' + '*'];
    run.diagnostics.push(...literals);
    const [plain,illustrated] = expectedReportBodies(f.dir,run);
    for (const source of [plain,illustrated]) {
      const native = readNativeMarkdown(JSON.parse(journalDocument(source)));
      expect(sameReport(native,source)).toBe(true);
      for (const fact of literals) {
        const mark = 'Диагностика: ' + fact;
        expect(native).toContain(mark);
        expect(sameReport(native.replace(mark, mark + '!'),source)).toBe(false);
      }
      for (const altered of [native.replace('***','**'), native.replace('=>','='),
        native.replace('[aria-readonly]','aria-readonly'),native.replace('__edit','_edit'),
        native.replace('&lt;literal&gt;','<literal>'),native.replace('C:\\work','C:work')])
        expect(sameReport(altered,source)).toBe(false);
    }
  } finally { f.cleanup(); }
});

test('old text-only Playwright diff can receive its PNG once while new journals preserve every literal sign', async()=>{
  const f=fixture();
  try {
    addScreenshot(f.dir);
    const file=join(f.dir,'result.json'),result=JSON.parse(readFileSync(file,'utf8')) as RunResult;
    const error=Object.values(result.tests).flatMap(Object.values).flatMap(t=>t.attempts).find(a=>a.status==='failed')!;
    error.error=['Received: hidden','- Expected  - 1','+ Received  + 3','','- TEST_A','+','+   ***','+   output + 7',
      '',String.raw`\+ actual slash`,'https://fixed.test/x-y?q=a+b'].join('\n');
    writeFileSync(file,JSON.stringify(result));
    const [plain,ill]=expectedReportBodies(f.dir,result);
    const old=initialDiffReadback(journalBody(result,undefined,false,true))!;
    const newText=readNativeMarkdown(JSON.parse(journalDocument(plain)));
    const illustrated=readNativeMarkdown(JSON.parse(journalDocument(ill)));
    expect(old).toContain('- Received  + 3');
    expect(old).not.toBe(newText);
    for(const [body,expected] of [[newText,plain],[illustrated,ill]]) {
      expect(sameReport(body,expected)).toBe(true);
      for(const change of [['+ Received','- Received'],['- TEST_A','+ TEST_A'],['+ 7','- 7'],['output','other'],
        ['\\+ actual slash','+ actual slash'],['x-y','x+y'],['q=a+b','q=a-b']]) {
        expect(body).toContain(change[0]);
        expect(sameReport(body.replace(...change as [string,string]),expected)).toBe(false);
      }
    }
    const doc={id:11,name:'fixture',parentId:3300,type:'document',markdown:old};
    f.client.docs.push(doc);
    const text=journalBody(result);
    const attach=()=>f.client.completeReportImages(11,operationId,text,ill,journalDocument(ill),undefined,old);
    for(const [from,to] of [['- Received','+ Received'],['+ 7','- 7'],['***','**'],['q=a+b','q=a-b'],['output','other']]){
      doc.markdown=old.replace(from,to);
      expect(doc.markdown).not.toBe(old);
      await expect(attach()).rejects.toThrow('Текст журнала');
    }
    doc.markdown=old;
    await attach();await attach();
    expect(f.client.imageWrites).toBe(1);
    expect(doc.markdown).toBe(illustrated);
  }finally{f.cleanup();}
});


class FilteredRegistry extends Fixture {
  filters=0;
  scans=0;
  constructor() {
    super();
    for (const row of this.table) Object.assign(row.data,{[at]:null,[status]:null},
      Object.fromEntries(Object.values(registryBrowsers).map(id => [id, null])));
  }
  filtered?: (page:Args)=>unknown;
  protected override async requestTool<T>(name:string,args:Args):Promise<T> {
    if (name==='datatable_get_schema') return {documentId:3282,columns:registryColumns} as T;
    if(name!=='datatable_get_rows') return super.requestTool<T>(name,args);
    if(!args.filters) {this.scans++;return super.requestTool<T>(name,args);}
    this.filters++;
    expect(args.documentId).toBe(3282);
    expect(args.offset).toBe(0);
    expect(args.limit).toBe(2);
    const [filter]=JSON.parse(String(args.filters));
    expect(filter).toEqual({columnId:idField,operator:'equals',value:'SM-0003'});
    const columns=JSON.parse(String(args.columns)) as string[];
    const matches=this.table.filter(r=>r.data[idField]===filter.value)
      .map(row=>({...row,data:Object.fromEntries(columns.map(column=>[column,row.data[column]]))}));
    const page={documentId:3282,offset:0,limit:2,hasMore:matches.length>2,rows:matches.slice(0,2)};
    return (this.filtered ? this.filtered(page) : page) as T;
  }
}
const registryBrowsers = { chrome, edge: 'or803vmrspmwic9023', firefox: 'l80kuax8h4nmwic99l4',
  webkit: 'zbh9mbaoyskmwic9xhn', yandex: 'yy3148d64krmwica4ul' };
const registryColumns = [
  { id: idField, name: 'ID', type: 'text' },
  { id: at, name: 'Последняя проверка', type: 'datetime' },
  { id: status, name: 'Фактический прогон', type: 'select', options: ['Упал', 'Работает'] },
  ...['Chrome', 'Edge', 'Firefox', 'Safari', 'Yandex'].map((name, index) =>
    ({ id: Object.values(registryBrowsers)[index], name, type: 'boolean' })),
  { id: 'mo5gkvrwgsgmw9tq2sj', name: 'Git code', type: 'url' },
];

test('registry schema accepts the five existing browser columns without requiring removed engine columns', async () => {
  class SchemaFixture extends RunJuxt {
    constructor(readonly columns: object[], readonly doc = 3282) { super('fixture'); }
    protected override async requestTool<T>(tool: string, args: Args) {
      expect(tool).toBe('datatable_get_schema');
      expect(args.documentId).toBe(3282);
      return { documentId: this.doc, columns: this.columns } as T;
    }
  }
  expect(await new SchemaFixture(registryColumns).checkRegistry()).toEqual(registryBrowsers);
  for (const columns of [
    registryColumns.filter(column => column.name !== 'Safari'),
    [...registryColumns, { id: 'other', name: 'Safari', type: 'text' }],
    [...registryColumns, { id: registryBrowsers.webkit, name: 'Other', type: 'text' }],
    registryColumns.map(column => column.name === 'Фактический прогон' ? { ...column, options: ['Работает'] } : column),
    registryColumns.map(column => column.name === 'Chrome' ? { ...column, id: 'unexpected-chrome' } : column),
    registryColumns.map(column => column.name === 'Safari' ? { ...column, id: 'unexpected-safari' } : column),
  ]) await expect(new SchemaFixture(columns).checkRegistry()).rejects.toThrow();
  await expect(new SchemaFixture(registryColumns, 3288).checkRegistry()).rejects.toThrow();
});

test('a dynamic browser cannot take the known Git code column', async () => {
  for (const browser of ['Safari', 'Yandex']) {
    class HijackedSchema extends RunJuxt {
      protected override async requestTool<T>(tool: string) {
        expect(tool).toBe('datatable_get_schema');
        return { documentId:3282, columns:registryColumns.filter(col => col.name !== browser)
          .map(col => col.name === 'Git code' ? {...col,name:browser,type:'boolean'} : col) } as T;
      }
    }
    await expect(new HijackedSchema('fixture').checkRegistry()).rejects.toThrow();
  }
});
test('a failed browser clears only its checkbox and preserves the other browser marks and manual fields', async () => {
  class ClearingRegistry extends FilteredRegistry {
    protected override async requestTool<T>(tool: string, args: Args): Promise<T> {
      if (tool !== 'datatable_update_row') return super.requestTool<T>(tool, args);
      const row = this.table.find(r => r.id === args.rowId)!;
      Object.assign(row.data, args.data);
      return { ok: true } as T;
    }
  }
  for (const column of Object.values(registryBrowsers)) {
    const client = new ClearingRegistry(), row = client.table.find(r => r.data[idField] === 'SM-0003')!;
    Object.assign(row.data, Object.fromEntries(Object.values(registryBrowsers).map(id => [id, true])),
      { 'ilyh9w71ybmw9tob5z': 'Manual steps remain intact' });
    const previous = structuredClone(row.data);
    const target = { id: 'SM-0003', uuid: row.id };
    const schema = await client.checkRegistry();
    const before = await client.inspectResult(target, schema);
    await client.record({ ...target, schema, before, after: { [column]: false } });
    expect(row.data).toEqual({ ...previous, [column]: false });
  }
});
for (const guarded of [false, true]) {
  test(`fresh registry reads refuse an edit before PATCH with guard=${guarded}`, async () => {
    const client = new FilteredRegistry(), row = client.table.find(r => r.data[idField] === 'SM-0003')!;
    const target = {id:'SM-0003', uuid:row.id};
    const initial = await client.inspectResult(target, registryBrowsers);
    const changed = '2026-11-26T10:00:00.000Z';
    const foreign = async () => { row.data[at] = changed; };
    client.table.reverse();
    if (!guarded) await foreign();
    await expect(client.record({ ...target, schema: registryBrowsers, before: initial,
      after: { [registryBrowsers.webkit]: false } }, guarded ? foreign : undefined)).rejects.toThrow('изменилась перед записью');
    expect(row.data[at]).toBe(changed);
    expect(row.data[registryBrowsers.webkit]).toBeNull();
    expect(client.filters).toBe(2);
    expect(client.scans).toBe(0);
    expect(client.writes).toEqual([]);
  });
}

test('historical registry reads continue to confirm old Chrome values without writing', async () => {
  const client = new FilteredRegistry(), row = client.table.find(r=>r.data[idField]==='SM-0003')!;
  const update = { id:'SM-0003', uuid:row.id, at:start, browsers:{chromium:false} };
  Object.assign(row.data, {[at]:start,[status]:'Упал',[chrome]:false});
  expect(await client.inspectHistoricalResult(update)).toBe('confirmed');
  row.data[chrome] = true;
  expect(await client.inspectHistoricalResult(update)).toBe('pending');
  expect(client.writes).toEqual([]);
});
test('filtered duplicate IDs, changed row identities and absent rows never receive a write',async()=>{
  for(const mode of ['duplicate','wrong uuid','absent']) {
    const client=new FilteredRegistry(),row=client.table.find(r=>r.data[idField]==='SM-0003')!;
    const update={id:'SM-0003',uuid:row.id};
    if(mode==='duplicate') client.table.push({id:operationId,data:{...row.data}});
    if(mode==='wrong uuid')row.id=operationId;
    if(mode==='absent')client.table=client.table.filter(r=>r!==row);
    await expect(client.inspectResult(update, registryBrowsers)).rejects.toThrow('UUID');
    expect(client.writes).toEqual([]);expect(client.filters).toBe(1);
  }
});
test('unsupported filters, wrong page or foreign rows fall back to the complete current registry',async()=>{
  const faults:((p:Args)=>unknown)[]=[()=>{throw Error('unsupported filter');},p=>({...p,documentId:3288}),p=>({...p,offset:1}),
    p=>({...p,limit:100}),p=>({...p,hasMore:true}),p=>({...p,total:30}),p=>({...p,rows:[]}),p=>({...p,rows:[{id:operationId,data:null}]}),
    p=>({...p,rows:[...(p.rows as object[]),{id:operationId,data:{[idField]:'SM-0040'}}]})];
  for (const column of [at, status, chrome]) faults.push(p => ({
    ...p, rows:(p.rows as {id:string;data:Args}[]).map(r => ({id:r.id,data:Object.fromEntries(
      Object.entries(r.data).filter(([key]) => key !== column))})),
  }));
  for (const blank of [null, '', 'invalid date']) faults.push(p => ({
    ...p, rows:(p.rows as {id:string;data:Args}[]).map(r => ({...r,data:{...r.data,[at]:blank}})),
  }));
  for(const fault of faults) {
    const client=new FilteredRegistry(),row=client.table.find(r=>r.data[idField]==='SM-0003')!;
    const update={id:'SM-0003',uuid:row.id,at:start,browsers:{chromium:true}};
    client.filtered=fault;
    row.data[at]='2026-11-26T10:00:00Z';
    expect(await client.inspectHistoricalResult(update)).toBe('newer');
    expect(client.writes).toEqual([]);expect(client.filters).toBe(1);expect(client.scans).toBe(1);
  }
});
