import { deepStrictEqual } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ChangingTable, DOC, type Juxt, type DocumentId } from './juxt';
import { makeSnapshot, parseSnapshot, referenceLinks, schemaColumns, snapshotMarkdown, type SnapshotPair } from './safe-export';
import { verifyWebPcSnapshot } from './web-pc-snapshot';

export const SNAPSHOT_ROOT = fileURLToPath(new URL('../snapshots/', import.meta.url));
const countAttempts = 3;
export type { SnapshotPair } from './safe-export';

async function readJson(file: string): Promise<unknown> {
  const json = await readFile(file, 'utf8');
  try {
    return JSON.parse(json);
  } catch {
    throw Error(`Некорректный JSON: ${file}.`);
  }
}

function validatePair({ input, webPc }: SnapshotPair): void {
  const links = input.schema.columns.find(column => column.id === 'r7_coverage_smoke');
  if (links?.name !== 'Связанные автотесты · web-pc' || links.type !== 'reference' ||
      links.referenceMultiple !== true || links.referenceDocumentId !== DOC.webPc ||
      input.schema.columns.some(column => column.id === 'r7_coverage_reg')) {
    throw Error('Таблица 3288: ожидается активная связь «Связанные автотесты · web-pc» с таблицей 3282.');
  }
  const registryId = webPc.schema.columns.find(column => column.id === links.referenceDisplayColumnId);
  if (registryId?.name !== 'ID' || registryId.type !== 'text') throw Error('Таблица 3282: связь должна отображать текстовый ID.');
  if (!input.schema.columns.some(column => column.name === 'ID' && column.type === 'text')) {
    throw Error('Таблица 3288: нужен текстовый ручной ID.');
  }
  const byUuid = new Map(webPc.rows.map(row => [row.id, row.data[registryId.id]]));
  for (const row of input.rows) {
    for (const link of referenceLinks(row.data[links.id])) {
      if (!byUuid.has(link.id) || byUuid.get(link.id) !== link.label) {
        throw Error(`Таблица 3288, ${row.id}: ссылка ${link.id} не совпадает с реестром web-pc.`);
      }
    }
  }
}

export async function readSnapshotPair(directory: string, secretValues?: readonly string[]): Promise<SnapshotPair> {
  const pair = {
    input: parseSnapshot(await readJson(join(directory, 'input.json')), DOC.input, secretValues),
    webPc: parseSnapshot(await readJson(join(directory, 'web-pc.json')), DOC.webPc, secretValues),
  };
  validatePair(pair);
  return pair;
}

async function readVerifiedPair(directory: string): Promise<SnapshotPair> {
  const pair = await readSnapshotPair(directory);
  for (const [name, snapshot] of [['input', pair.input], ['web-pc', pair.webPc]] as const) {
    if (await readFile(join(directory, name + '.md'), 'utf8') !== snapshotMarkdown(snapshot)) {
      throw Error(`Таблица ${snapshot.documentId}: Markdown отличается от JSON.`);
    }
  }
  return pair;
}

export async function readCurrentSnapshot(root = SNAPSHOT_ROOT): Promise<SnapshotPair & { directory: string }> {
  const pointer = await readJson(join(root, 'current.json')) as { directory?: unknown } | null;
  const name = pointer?.directory;
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) throw Error('Некорректный указатель current.json.');
  const directory = resolve(root, name);
  return { ...await readVerifiedPair(directory), directory };
}

async function readLiveTable(juxt: Pick<Juxt, 'call' | 'rows'>, documentId: DocumentId) {
  const schema = await juxt.call<{ documentId?: number; columns: unknown }>('datatable_get_schema', { documentId });
  if (schema.documentId !== undefined && schema.documentId !== documentId) throw Error(`Таблица ${documentId}: получена чужая схема.`);
  const columns = schemaColumns(documentId, schema.columns);
  return { columns, rows: await juxt.rows(documentId, columns.map(column => column.id)) };
}

export async function writeSnapshotPair(root: string, pair: SnapshotPair, requireRegistered = false): Promise<string> {
  validatePair(pair);
  await mkdir(root, { recursive: true });
  const staging = await mkdtemp(join(root, '.snapshot-'));
  const stagedPair = join(staging, 'pair');
  const name = pair.input.exportedAt.replace(/[:+.]/g, '-') + '-' + randomUUID();
  const directory = join(root, name);
  const pointer = join(staging, 'current.json');
  let directoryReserved = false;
  try {
    await mkdir(stagedPair);
    for (const [table, snapshot] of [['input', pair.input], ['web-pc', pair.webPc]] as const) {
      await writeFile(join(stagedPair, table + '.json'), JSON.stringify(snapshot, null, 2) + '\n');
      await writeFile(join(stagedPair, table + '.md'), snapshotMarkdown(snapshot));
    }
    const persisted = await readVerifiedPair(stagedPair);
    try { deepStrictEqual(persisted, pair); }
    catch { throw Error('Значения сохранённого среза отличаются от проверенного источника.'); }
    await verifyWebPcSnapshot(persisted, requireRegistered);
    await writeFile(pointer, JSON.stringify({ directory: name }, null, 2) + '\n', { flag: 'wx' });
    // Резервируем имя эксклюзивно, чтобы не заменить даже пустой чужой каталог.
    await mkdir(directory);
    directoryReserved = true;
    await rename(stagedPair, directory);
    await rename(pointer, join(root, 'current.json'));
  } catch (error) {
    if (directoryReserved) await rm(directory, { recursive: true, force: true });
    throw error;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return directory;
}

export async function refreshSnapshot(root: string, juxt: Pick<Juxt, 'call' | 'rows'>,
  now = () => new Date().toISOString(), secretValues: readonly string[] = []): Promise<string> {
  const readPair = async () => ({
    input: await readLiveTable(juxt, DOC.input),
    webPc: await readLiveTable(juxt, DOC.webPc),
  });
  for (let attempt = 1; ; attempt++) {
    let first;
    try {
      first = await readPair();
      if (!isDeepStrictEqual(first, await readPair())) throw new ChangingTable('Схема или строки изменились между чтениями пары Juxt.');
    } catch (error) {
      if (error instanceof ChangingTable && attempt < countAttempts) continue;
      throw error;
    }
    const exportedAt = now();
    return writeSnapshotPair(root, {
      input: makeSnapshot(DOC.input, first.input.columns, first.input.rows, exportedAt, secretValues),
      webPc: makeSnapshot(DOC.webPc, first.webPc.columns, first.webPc.rows, exportedAt, secretValues),
    }, true);
  }
}
