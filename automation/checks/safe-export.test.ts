import { expect, spyOn, test } from 'bun:test';
import * as crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { refreshSnapshot, readCurrentSnapshot, readSnapshotPair, writeSnapshotPair } from '../runner/backup';
import { Juxt, type ReadTool } from '../runner/juxt';
import { makeSnapshot, parseSnapshot, snapshotMarkdown, type Snapshot } from '../runner/safe-export';
import { verifyWebPcSnapshot } from '../runner/web-pc-snapshot';
import manifest from '../catalog/web-pc.json';
import { campaignTests } from '../catalog/entries';

const inputColumns: Snapshot['schema']['columns'] = [
  { id: 'id', name: 'ID', type: 'text' },
  { id: 'select', name: 'Автотест', type: 'select' },
  { id: 'pre', name: 'Предусловие', type: 'multilineText' },
  { id: 'post', name: 'Постусловие', type: 'multilineText' },
  { id: 'steps', name: 'Шаги', type: 'multilineText' },
  { id: 'journal', name: 'Журнал', type: 'url' },
  { id: 'new', name: 'Новая колонка', type: 'text' },
  { id: 'feedback', name: 'Обратная связь от агента', type: 'multilineText' },
  { id: 'manualKind', name: 'Вид', type: 'select' },
  { id: 'r7_coverage_smoke', name: 'Связанные автотесты · web-pc', type: 'reference', referenceMultiple: true, referenceDocumentId: 3282, referenceDisplayColumnId: 'id' },
];
const registryColumns: Snapshot['schema']['columns'] = [
  inputColumns[0], inputColumns[2], inputColumns[3],
  { id: 'kind', name: 'Вид', type: 'select' },
  { id: 'result', name: 'Фактический прогон', type: 'select' },
  { id: 'checked', name: 'Последняя проверка', type: 'datetime' },
];
const uuid = (n: number) => '11111111-1111-1111-1111-' + String(n).padStart(12, '0');
const journal = 'https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3300';
const time = '2026-11-24T12:00:00Z';
const registry = [...manifest.tests, ...campaignTests].map(test => ({
  id: test.registryRowId,
  data: { id: test.id, kind: test.role === 'regress' ? 'regress' : 'smoke',
    ...(manifest.tests.some(item => item.id === test.id) && { result: 'Работает', checked: time }) },
}));
const requiredInputRows = manifest.tests.filter(test => test.role === 'smoke').map(test => {
  const source = readFileSync(new URL('../../' + test.file, import.meta.url), 'utf8');
  const id = /^\/\/ Источник:.*строка ([\da-f-]+)$/im.exec(source)![1];
  return { id, data: { select: 'Готово', feedback: journal, r7_coverage_smoke: [
    { id: registry.find(row => row.data.id === test.id)!.id, label: test.id },
  ] } };
});
const sm1Uuid = registry.find(row => row.data.id === 'SM-0001')!.id;
const data = {
  id: 'Ручной-42', select: null, pre: 'условие\nвторая строка', post: 'нет',
  steps: 'Автор | шаг\nследующий шаг', journal, new: 'произвольное поле',
  r7_coverage_smoke: [{ id: sm1Uuid, label: 'SM-0001' }],
};
function fixture(problem?: 'page' | 'duplicate') {
  const offsets: number[] = [];
  const client = new Juxt('test-token');
  client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) => {
    const { documentId, offset, limit } = args;
    const input = documentId === 3288;
    if (tool === 'datatable_get_schema') return { documentId, columns: input ? inputColumns : registryColumns } as T;
    expect(limit).toBe(100);
    if (input) offsets.push(Number(offset));
    const rows = input && problem
      ? offset === 0 ? Array.from({ length: 100 }, (_, i) => ({ id: uuid(i), data }))
        : problem === 'duplicate' ? [{ id: uuid(0), data }] : (() => { throw Error('page failed'); })()
      : (input ? [{ id: uuid(0), data }, ...requiredInputRows, ...campaignTests.map(test => ({ id: test.sourceUuid, data: { select: 'В работе', manualKind: test.role } }))]
          : registry).slice(Number(offset), Number(offset) + Number(limit));
    return { documentId, offset, limit, rows } as T;
  };
  return { client, offsets };
}

test('exports all live columns, preserves typed blanks, references, journal and multiline values', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  try {
    const { client } = fixture();
    await refreshSnapshot(root, client, () => time);
    const { input, webPc, directory } = await readCurrentSnapshot(root);
    expect(input.rows[0].data).toEqual(data);
    expect(input.schema.columns).toEqual(inputColumns);
    expect(input.exportedAt).toBe(time);
    expect(webPc.rows.find(row => row.data.id === 'SM-0001')?.id).toBe(sm1Uuid);
    const md = await readFile(join(directory, 'input.md'), 'utf8');
    expect(md).toContain('Автор \\| шаг<br>следующий шаг');
    expect(md).toContain('условие<br>вторая строка | нет');
    expect(md).toContain('Ручной-42 |  |');
    expect(md).toContain('Новая колонка');
    expect(md).toContain('произвольное поле');
    expect(md).toContain(journal.replace('&', '&amp;'));
    expect(md).toContain('SM-0001 (' + sm1Uuid + ')');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test.each(['page', 'duplicate'] as const)('second-page %s leaves pointer and all four files untouched', async problem => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  try {
    await refreshSnapshot(root, fixture().client, () => time);
    const { directory } = await readCurrentSnapshot(root);
    const files = await readdir(directory);
    expect(files).toHaveLength(4);
    const pointer = await readFile(join(root, 'current.json'));
    const before = await Promise.all(files.map(file => readFile(join(directory, file))));
    const { client, offsets } = fixture(problem);
    await expect(refreshSnapshot(root, client, () => time)).rejects.toThrow(problem === 'page' ? 'page failed' : /повтор/);
    expect(offsets.slice(0, 2)).toEqual([0, 100]);
    expect(await readFile(join(root, 'current.json'))).toEqual(pointer);
    expect(await Promise.all(files.map(file => readFile(join(directory, file))))).toEqual(before);
    expect(await readdir(root)).toHaveLength(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('stored Markdown is checked against the JSON source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  try {
    await refreshSnapshot(root, fixture().client, () => time);
    const { directory } = await readCurrentSnapshot(root);
    await writeFile(join(directory, 'input.md'), 'утраченные поля');
    await expect(readCurrentSnapshot(root)).rejects.toThrow(/Markdown/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rereads both tables when stable pagination still observes a changed value', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  try {
    const { client } = fixture();
    const call = client.call.bind(client);
    let inputSchemaReads = 0;
    let registrySchemaReads = 0;
    client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) => {
      const result = await call<T>(tool, args);
      if (tool === 'datatable_get_schema') {
        if (args.documentId === 3288) inputSchemaReads++;
        else registrySchemaReads++;
      } else if (args.documentId === 3288 && args.offset === 0 && inputSchemaReads >= 2) {
        const page = result as { rows: { data: typeof data }[] };
        page.rows[0].data = { ...data, new: 'обновлено' };
      }
      return result;
    };
    await refreshSnapshot(root, client, () => time);
    expect(inputSchemaReads).toBe(4);
    expect(registrySchemaReads).toBe(4);
    expect((await readCurrentSnapshot(root)).input.rows[0].data.new).toBe('обновлено');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('unsupported column leaves the last complete snapshot selected', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  try {
    await refreshSnapshot(root, fixture().client, () => time);
    const pointer = await readFile(join(root, 'current.json'));
    const { client } = fixture();
    const call = client.call.bind(client);
    client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) =>
      tool === 'datatable_get_schema' && args.documentId === 3282
        ? { documentId: 3282, columns: [...registryColumns, { id: 'unsupported', name: 'Особое поле', type: 'unknown' }] } as T
        : call<T>(tool, args);
    await expect(refreshSnapshot(root, client, () => time)).rejects.toThrow(/3282.*Особое поле/);
    expect(await readFile(join(root, 'current.json'))).toEqual(pointer);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('exports document cells with safe titles and rejects invalid or duplicate document IDs', () => {
  const columns = [...registryColumns, { id: 'samples', name: 'Эталон', type: 'documents' }];
  const link = { documentId: 3512, name: 'Тест | secret-marker', type: 'document' };
  const row = { id: sm1Uuid, data: { samples: [link] } };
  const snapshot = makeSnapshot(3282, columns, [row], time, ['secret-marker']);
  expect(snapshot.rows[0].data.samples).toEqual([{ ...link, name: 'Тест | [REDACTED]' }]);
  expect(snapshotMarkdown(snapshot)).toContain('Тест \\| \\[REDACTED\\] (3512)');
  for (const samples of [[link, link], [{ ...link, documentId: 0 }], [{ ...link, type: 'folder' }]]) {
    expect(() => makeSnapshot(3282, columns, [{ ...row, data: { samples } }], time)).toThrow(/ссылка на документ/);
  }
});

test('document cells remain readable when redaction removes the entire title', () => {
  const columns = [...registryColumns, { id: 'samples', name: 'Эталон', type: 'documents' }];
  const samples = [
    { documentId: 3512, name: 'image.png', type: 'document' },
    { documentId: 3513, name: ' image.png ', type: 'document' },
  ];
  const snapshot = makeSnapshot(3282, columns, [{ id: sm1Uuid, data: { samples } }], time);
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshot)), 3282);
  expect(parsed.rows[0].data.samples).toEqual(samples.map(link => ({ ...link, name: '[REDACTED]' })));
  const markdown = snapshotMarkdown(parsed);
  expect(markdown).toContain('\\[REDACTED\\] (3512), \\[REDACTED\\] (3513)');
  expect(markdown).not.toContain('image.png');
});

const attachmentColumns = [...registryColumns,
  { id: 'samples', name: 'Эталон', type: 'documents' },
  { id: 'files', name: 'Trace', type: 'files' },
  { id: 'images', name: 'PNG', type: 'imageList' }];
const attachmentFile = { guid: 'fixture-file', url: '/api/files/1/a.pdf', name: 'capture.png', mimeType: 'application/pdf', size: 12 };

test('typed attachments and linked documents roundtrip without fetching or embedding files', () => {
  const values = { samples: [
    { documentId: 3512, name: 'Эталон', type: 'document', link: true },
    { documentId: 3513, name: 'Другой', type: 'document', link: false },
    { documentId: 3514, name: 'Дочерний', type: 'document' },
  ], files: [attachmentFile], images: [{ url: '/uploads/a.png', thumb: 'https://files.example/a-thumb.png' }] };
  const snapshot = makeSnapshot(3282, attachmentColumns, [{ id: uuid(101), data: values }], time);
  expect(snapshot.rows[0].data).toEqual(values);
  expect(parseSnapshot(JSON.parse(JSON.stringify(snapshot)), 3282)).toEqual(snapshot);
  const md = snapshotMarkdown(snapshot);
  expect(md).toContain('capture.png');
  expect(md).toContain('/uploads/a.png');
  expect(md).toContain('/api/files/1/a.pdf');
  expect(md).not.toContain('![');
  for (const empty of [null, []]) {
    const blank = makeSnapshot(3282, attachmentColumns, [{ id: uuid(102), data: { files: empty, images: empty } }], time);
    expect(blank.rows[0].data).toEqual({ files: empty, images: empty });
    expect(parseSnapshot(blank, 3282)).toEqual(blank);
  }
});

test('typed attachments remove capabilities and credentials but preserve server paths and filenames', () => {
  const snapshot = makeSnapshot(3282, attachmentColumns, [{ id: uuid(101), data: {
    files: [{ ...attachmentFile, guid: 'known-marker', url: '/api/files/1/a.pdf?t=unguessable-fixture#fragment-secret', name: 'known-marker.png' }],
    images: [{ url: '/uploads/a.png?t=another-capability', thumb: 'https://user:password@files.example/a.png?X-Amz-Signature=signed-marker#private-fragment' }],
  } }], time, ['known-marker']);
  const text = JSON.stringify(snapshot) + snapshotMarkdown(snapshot);
  for (const secret of ['known-marker', 'unguessable-fixture', 'fragment-secret', 'another-capability', 'signed-marker', 'private-fragment', 'user:password']) expect(text).not.toContain(secret);
  expect(snapshot.rows[0].data.images).toEqual([{ url: '/uploads/a.png', thumb: 'https://files.example/a.png' }]);
  expect(snapshot.rows[0].data.files).toEqual([{ ...attachmentFile, guid: '[REDACTED]', name: '[REDACTED].png' }]);
  expect(parseSnapshot(JSON.parse(JSON.stringify(snapshot)), 3282)).toEqual(snapshot);
});

test('typed attachments and linked documents reject malformed metadata and local or executable URLs', () => {
  const reject = (data: unknown) => expect(() => makeSnapshot(3282, attachmentColumns, [{ id: uuid(101), data }], time)).toThrow();
  for (const files of ['file', [null], ['file'], [{ ...attachmentFile, extra: true }],
    [{ ...attachmentFile, url: undefined }], [{ ...attachmentFile, guid: 12 }], [{ ...attachmentFile, mimeType: false }],
    ...[-1, 0.1, Number.MAX_SAFE_INTEGER + 1, NaN].map(size => [{ ...attachmentFile, size }])]) reject({ files });
  for (const images of [{ url: '/uploads/a.png' }, ['image'], [{ url: '/uploads/a.png', thumb: 1 }],
    [{ url: '/uploads/a.png', extra: 'unexpected' }]]) reject({ images });
  for (const url of ['data:image/png;base64,AAAA', 'blob:https://files.example/id', 'javascript:alert(1)', 'file:///tmp/a.png',
    '//foreign.example/a.png', '/\\foreign.example/a.png', '/uploads/a\n.png', '/uploads/a\t.png', '/Users/operator/a.png',
    '/home/operator/a.png', '/root/operator/a.png', '/private/runs/a.png', 'C:\\Users\\operator\\a.png', '../a.png',
    '/uploads/a%0a.png', '/uploads/a%5c.png', '/uploads/..//files.example/a.png']) {
    reject({ files: [{ ...attachmentFile, url }] });
    reject({ images: [{ url }] });
    reject({ images: [{ url: '/uploads/a.png', thumb: url }] });
  }
  for (const link of ['false', null, 1]) reject({ samples: [{ documentId: 3512, name: 'Эталон', type: 'document', link }] });
  reject({ samples: [{ documentId: 3512, name: 'Эталон', type: 'document', link: true, extra: true }] });
  reject({ files: [{ ...attachmentFile, name: '/Users/operator/capture.png' }] });
});

test('typed attachment URL sanitization never returns an unreadable snapshot', () => {
  for (const [url, secret] of [['https://private-host.example/a.png', 'private-host.example'],
    ['/uploads/secret.png', '/uploads/secret.png']]) {
    expect(() => makeSnapshot(3282, attachmentColumns, [{ id: uuid(101), data: { images: [{ url }] } }], time, [secret])).toThrow();
  }
  const snapshot = makeSnapshot(3282, attachmentColumns, [{ id: uuid(101), data: {
    images: [{ url: '/uploads/a%20b.png', thumb: '/uploads/thumb.png' }],
  } }], time);
  expect(parseSnapshot(JSON.parse(JSON.stringify(snapshot)), 3282)).toEqual(snapshot);
  expect(snapshotMarkdown(snapshot)).toContain('/uploads/a%20b.png');
  for (const url of ['/uploads/a%20b.png?t=secret', '/uploads/a%20b.png#fragment',
    'https://user:password@files.example/a.png', '/uploads/folder/../a%20b.png']) {
    const changed = structuredClone(snapshot);
    changed.rows[0].data.images = [{ url }];
    expect(() => parseSnapshot(changed, 3282)).toThrow();
  }
});

test('malformed typed attachment leaves the complete live snapshot and pointer unchanged', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-attachment-export-'));
  try {
    const { client } = fixture();
    const call = client.call.bind(client);
    let bad = false;
    client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) => {
      const result = await call<T>(tool, args);
      if (args.documentId !== 3282) return result;
      if (tool === 'datatable_get_schema') return { ...result, columns: attachmentColumns } as T;
      const page = result as { rows: { id: string; data: object }[] };
      return { ...page, rows: page.rows.map((row, i) => args.offset === 0 && i === 0
        ? { ...row, data: { ...row.data, files: [{ ...attachmentFile, size: bad ? -1 : 12 }] } } : row) } as T;
    };
    await refreshSnapshot(root, client, () => time);
    const before = await readCurrentSnapshot(root);
    const pointer = await readFile(join(root, 'current.json'));
    bad = true;
    await expect(refreshSnapshot(root, client, () => time)).rejects.toThrow();
    expect(await readFile(join(root, 'current.json'))).toEqual(pointer);
    expect(await readCurrentSnapshot(root)).toEqual(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('trusted import preserves original timestamps and rechecks the whole pair', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  const dest = await mkdtemp(join(tmpdir(), 'r7-import-'));
  try {
    const source = await refreshSnapshot(root, fixture().client, () => time);
    const pair = await readSnapshotPair(source, []);
    await writeSnapshotPair(dest, pair);
    const { input, webPc } = await readCurrentSnapshot(dest);
    expect({ input, webPc }).toEqual(pair);
    expect(input.exportedAt).toBe(time);
    expect(webPc.exportedAt).toBe(time);
  } finally {
    await Promise.all([rm(root, { recursive: true, force: true }), rm(dest, { recursive: true, force: true })]);
  }
});

test('registry Git links may be empty or point to the matching test', async () => {
  const snapshot = await readCurrentSnapshot();
  const column = snapshot.webPc.schema.columns.find(column => column.name === 'Git code')!.id;
  const spec = manifest.tests[0];
  const row = snapshot.webPc.rows.find(row => row.id === spec.registryRowId)!;
  row.data[column] = 'https://github.com/tivan-test/R7-Autotests4.0/blob/main/' + spec.file;
  await verifyWebPcSnapshot(snapshot);
  row.data[column] = 'https://github.com/tivan-test/R7-Autotests4.0/blob/main/' + manifest.tests[1].file;
  await expect(verifyWebPcSnapshot(snapshot)).rejects.toThrow('Git code');
});

test('changing the registry UUID and its input link together still fails the historical check', async () => {
  const snapshot = await readCurrentSnapshot();
  const id = snapshot.webPc.schema.columns.find(column => column.name === 'ID')!.id;
  const registry = snapshot.webPc.rows.find(row => row.data[id] === 'SM-0001')!;
  const source = snapshot.input.rows.find(row => (row.data.r7_coverage_smoke as { id: string }[] | undefined)
    ?.some(link => link.id === registry.id))!;
  registry.id = uuid(999);
  source.data.r7_coverage_smoke = [{ id: registry.id, label: 'SM-0001' }];
  await expect(verifyWebPcSnapshot(snapshot)).rejects.toThrow(/исторический UUID SM-0001/);
});

test('lookup tables and MCP methods outside the read scope are rejected locally', async () => {
  const client = new Juxt('test-token');
  await expect(client.call('datatable_get_schema', { documentId: 3345 })).rejects.toThrow(/только чтение/);
  await expect(client.call('doc_upsert' as ReadTool, { documentId: 3288 })).rejects.toThrow(/только чтение/);
});

test('pagination requests an empty page after a full page without continuation metadata', async () => {
  const { client, offsets } = fixture();
  const call = client.call.bind(client);
  client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) => {
    const result = await call<T>(tool, args);
    if (tool === 'datatable_get_rows' && args.documentId === 3288) {
      const page = result as { rows: unknown[] };
      page.rows = args.offset === 0 ? Array.from({ length: 100 }, (_, i) => ({ id: uuid(i), data })) : [];
    }
    return result;
  };
  expect(await client.rows(3288, ['id'])).toHaveLength(100);
  expect(offsets).toEqual([0, 100]);
});

test('diagnostic secrets are removed from JSON and Markdown without changing the author’s conditions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-export-'));
  try {
    const { client } = fixture();
    const call = client.call.bind(client);
    const secret = 'fixture-secret-123';
    const diagnostic = `Шаг завершился\nAuthorization: Bearer ${secret}\nсверка сохранена`;
    client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) => {
      const result = await call<T>(tool, args);
      if (tool === 'datatable_get_rows' && args.documentId === 3288 && args.offset === 0) {
        const page = result as { rows: { data: typeof data }[] };
        page.rows[0].data = { ...data, new: diagnostic };
      }
      return result;
    };
    const directory = await refreshSnapshot(root, client, () => time, [secret]);
    for (const file of ['input.json', 'input.md']) {
      const saved = await readFile(join(directory, file), 'utf8');
      expect(saved).not.toContain(secret);
      expect(saved).toContain('REDACTED');
    }
    expect((await readCurrentSnapshot(root)).input.rows[0].data.pre).toBe(data.pre);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test.each(['missing setup', 'coordinated UUID change'] as const)('activation rejects %s without changing the stored pair', async problem => {
  const root = await mkdtemp(join(tmpdir(), 'r7-activate-'));
  try {
    const original = await readCurrentSnapshot();
    const directory = await writeSnapshotPair(root, { input: original.input, webPc: original.webPc });
    const paths = [join(root, 'current.json'), ...(await readdir(directory)).map(file => join(directory, file))];
    expect(paths).toHaveLength(5);
    const before = await Promise.all(paths.map(path => readFile(path)));
    const changed = structuredClone({ input: original.input, webPc: original.webPc });
    const id = changed.webPc.schema.columns.find(column => column.name === 'ID')!.id;
    if (problem === 'missing setup') changed.webPc.rows = changed.webPc.rows.filter(row => row.data[id] !== 'SM-0000');
    else {
      const registry = changed.webPc.rows.find(row => row.data[id] === 'SM-0001')!;
      const ref = changed.input.rows.flatMap(row => row.data.r7_coverage_smoke as { id: string }[] ?? [])
        .find(ref => ref.id === registry.id)!;
      registry.id = ref.id = uuid(999);
    }
    const expected = problem === 'missing setup' ? /SM-0000/ : /исторический UUID SM-0001/;
    const source = await mkdtemp(join(tmpdir(), 'r7-source-'));
    try {
      await writeFile(join(source, 'input.json'), JSON.stringify(changed.input));
      await writeFile(join(source, 'web-pc.json'), JSON.stringify(changed.webPc));
      await expect(writeSnapshotPair(root, await readSnapshotPair(source, []))).rejects.toThrow(expected);
    } finally {
      await rm(source, { recursive: true, force: true });
    }
    const client = new Juxt('test-token');
    client.call = async <T>(tool: ReadTool, args: Record<string, unknown>) => {
      const table = args.documentId === 3288 ? changed.input : changed.webPc;
      if (tool === 'datatable_get_schema') return table.schema as T;
      const offset = Number(args.offset);
      const limit = Number(args.limit);
      return { offset, limit, hasMore: offset + limit < table.rows.length, rows: table.rows.slice(offset, offset + limit) } as T;
    };
    await expect(refreshSnapshot(root, client, () => time)).rejects.toThrow(expected);
    expect(await Promise.all(paths.map(path => readFile(path)))).toEqual(before);
    expect(await readdir(root)).toHaveLength(2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a directory name collision preserves the current pointer and every file of the existing export', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-activate-'));
  const forcedUuid = '12345678-1111-1111-1111-111111111111';
  const random = spyOn(crypto, 'randomUUID').mockReturnValue(forcedUuid as ReturnType<typeof crypto.randomUUID>);
  try {
    const { input, webPc } = await readCurrentSnapshot();
    const directory = await writeSnapshotPair(root, { input, webPc });
    const paths = [join(root, 'current.json'), ...(await readdir(directory)).map(file => join(directory, file))];
    expect(paths).toHaveLength(5);
    const before = await Promise.all(paths.map(path => readFile(path)));
    const foreignPointer = join(root, '.' + basename(directory) + '.json');
    await writeFile(foreignPointer, 'указатель другого экспорта');
    await expect(writeSnapshotPair(root, { input, webPc })).rejects.toThrow();
    expect(await Promise.all(paths.map(path => readFile(path)))).toEqual(before);
    expect(await readFile(foreignPointer, 'utf8')).toBe('указатель другого экспорта');
    expect(await readdir(root)).toHaveLength(3);
  } finally {
    random.mockRestore();
    await rm(root, { recursive: true, force: true });
  }
});

test('failed pointer publication cleans only this attempt and preserves the previous snapshot', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-activate-'));
  try {
    const { input, webPc } = await readCurrentSnapshot();
    const directory = await writeSnapshotPair(root, { input, webPc });
    const pointer = join(root, 'current.json');
    const paths = [pointer, ...(await readdir(directory)).map(file => join(directory, file))];
    expect(paths).toHaveLength(5);
    const before = await Promise.all(paths.map(path => readFile(path)));
    const contents = await readdir(root);
    const originalRename = fs.rename;
    const rename = spyOn(fs, 'rename').mockImplementation(async (source, destination) => {
      if (destination === pointer) throw Error('pointer publication failed');
      return originalRename(source, destination);
    });
    try {
      await expect(writeSnapshotPair(root, { input, webPc })).rejects.toThrow('pointer publication failed');
    } finally {
      rename.mockRestore();
    }
    expect(await Promise.all(paths.map(path => readFile(path)))).toEqual(before);
    expect(await readdir(root)).toEqual(contents);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('C2 snapshot accepts additive browser-only results and preserves history', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-additive-snapshot-'));
  try {
    await refreshSnapshot(root, fixture().client, () => time);
    const { input, webPc } = await readCurrentSnapshot(root);
    const historic = { input: structuredClone(input), webPc: structuredClone(webPc) };
    const [first, second] = campaignTests;
    webPc.schema.columns.push(
      { id: 'chrome', name: 'Chrome', type: 'boolean' },
      { id: 'safari', name: 'Safari', type: 'boolean' },
    );
    const legacy = webPc.rows.find(row => row.id === sm1Uuid)!;
    Object.assign(legacy.data, { chrome: true, safari: false });
    await writeSnapshotPair(root, { input, webPc });
    const archive = await readCurrentSnapshot(root);
    webPc.schema.columns.push(
      { id: 'webkit', name: 'WebKit', type: 'boolean' },
      { id: 'chromium', name: 'Chromium', type: 'boolean' },
    );
    const one = webPc.rows.find(row => row.id === first.registryRowId)!;
    const two = webPc.rows.find(row => row.id === second.registryRowId)!;
    Object.assign(one.data, { chrome: true, webkit: false });
    Object.assign(two.data, { chromium: false });
    await writeSnapshotPair(root, { input, webPc });
    const current = await readCurrentSnapshot(root);
    expect(current.input).toEqual(historic.input);
    expect(current.webPc.rows.find(row => row.id === sm1Uuid)).toEqual(archive.webPc.rows.find(row => row.id === sm1Uuid));
    expect(current.webPc.rows.find(row => row.id === one.id)?.data).toMatchObject({ chrome: true, webkit: false });
    expect(current.webPc.rows.find(row => row.id === two.id)?.data).toMatchObject({ chromium: false });
    for (const column of [{ id: 'chrome', name: 'WebKit', type: 'boolean' }, { id: 'webkit', name: 'WebKit', type: 'text' }] as const) {
      const bad = structuredClone(current);
      bad.webPc.schema.columns[bad.webPc.schema.columns.findIndex(item => item.name === 'WebKit')] = column;
      await expect(verifyWebPcSnapshot(bad)).rejects.toThrow();
    }
    const badLink = structuredClone(current);
    badLink.input.rows[0].data.r7_coverage_smoke = [{ id: two.id, label: first.id }];
    await expect(writeSnapshotPair(root, badLink)).rejects.toThrow(/ссылка/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
