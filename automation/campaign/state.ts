// Неизменяемая исходная ведомость кампании. Внешние операции начинаются после её сохранения.
import { createHash, randomUUID } from 'node:crypto';
import { access, link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import manifest from '../catalog/web-pc.json';
import { isRowId } from '../runner/juxt';
import { referenceLinks, type Snapshot, type SnapshotPair } from '../runner/safe-export';
import { verifyWebPcSnapshot } from '../runner/web-pc-snapshot';

const fields = ['Вид', 'Раздел', 'Описание', 'Предусловие', 'Шаги воспроизведения', 'Ожидание',
  'Постусловие', 'Кол-во Требуемых Аккаунтов', 'Автор'] as const;
type Provenance = { mode: 'verified-snapshot' | 'live'; directory: string; codeSha: string };
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const byText = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;

function columnId(table: Snapshot, name: string): string {
  const matches = table.schema.columns.filter(column => column.name === name);
  if (matches.length !== 1) throw Error(`Таблица ${table.documentId}: ожидался один столбец «${name}».`);
  return matches[0].id;
}

function deviceHint(description: string, steps: string, precondition: string): string | null {
  if (/(?:в|на) веб-клиенте/i.test(steps) && !/мобильн[а-яё]* клиент/i.test(steps)) return null;
  const text = [description, steps, precondition].join('\n');
  if (/\bAndroid\b/i.test(text)) return 'Android';
  if (/\biOS\b/i.test(text)) return 'iOS';
  if (/(?:на|с|в) (?:поддерживаем[а-яё]* )?мобильн[а-яё]* клиент/i.test(text)) return 'мобильный клиент';
  return null;
}

function inputRows(table: Snapshot) {
  const columns = fields.map(field => columnId(table, field));
  const statusId = columnId(table, 'Автотест');
  const seen = new Set<string>();
  return table.rows.map((row, sourceOrder) => {
    const sourceUuid = row.id.toLowerCase();
    if (!isRowId(sourceUuid) || seen.has(sourceUuid)) throw Error(`Некорректный или повторный UUID: ${sourceUuid}.`);
    seen.add(sourceUuid);
    const values = columns.map(id => {
      const value = row.data[id];
      if (value != null && typeof value !== 'string') throw Error(`Строка ${sourceUuid}: неверный тип поля ${id}.`);
      return value?.replace(/\r\n?/g, '\n') ?? '';
    });
    const [kind, section, description, precondition, steps, , , accounts] = values;
    return { sourceUuid, sourceOrder, sourceRevision: digest(values), kind, section, accounts,
      device: deviceHint(description, steps, precondition), status: String(row.data[statusId] ?? ''),
      links: referenceLinks(row.data.r7_coverage_smoke) };
  });
}
type Source = ReturnType<typeof inputRows>[number] & { inCohort: boolean };

export async function captureBaseline(campaignId: string, pair: SnapshotPair, provenance: Provenance,
  agreedUuids?: readonly string[]) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(campaignId) || !/^[a-f\d]{40}$/.test(provenance.codeSha))
    throw Error('Требуется идентификатор кампании и полный SHA рабочей версии.');
  if (pair.input.documentId !== 3288 || pair.webPc.documentId !== 3282 || pair.input.exportedAt !== pair.webPc.exportedAt)
    throw Error('Ожидалась пара таблиц 3288 и 3282 из одной выгрузки.');
  const rows = inputRows(pair.input);
  await verifyWebPcSnapshot(pair);
  const agreed = agreedUuids && new Set(agreedUuids.map(uuid => uuid.toLowerCase()));
  const known = new Set(rows.map(row => row.sourceUuid));
  if (agreed && (agreed.size !== agreedUuids!.length || [...agreed].some(uuid => !known.has(uuid))))
    throw Error('В согласованной ведомости есть неизвестный или повторный UUID.');
  const historicalIds = new Set(Array.from({ length: 10 }, (_, index) => 'SM-' + String(index + 1).padStart(4, '0')));
  const historicalReady = rows.filter(row => row.status === 'Готово' && row.links.some(link => historicalIds.has(link.label)));
  if (historicalReady.length !== 10 || historicalReady.some(row => agreed?.has(row.sourceUuid)))
    throw Error('Требуются десять отдельных исторических строк вне согласованной когорты.');
  const sources: Source[] = rows.map(row => ({ ...row, inCohort: agreed ? agreed.has(row.sourceUuid) : row.status === '' }));
  const gitColumn = columnId(pair.webPc, 'Git code');
  const registryByUuid = new Map(pair.webPc.rows.map(row => [row.id, row]));
  const activeTests = manifest.tests.map(test => ({ ...test, gitCode: registryByUuid.get(test.registryRowId)?.data[gitColumn] ?? null }));
  return { version: 1, campaignId, provenance, exportedAt: pair.input.exportedAt, tables: { input: pair.input, webPc: pair.webPc }, sources,
    historicalReady: historicalReady.map(({ sourceUuid, links }) => ({ sourceUuid, links })), activeTests, issuedIds: manifest.issuedIds };
}
export type Baseline = Awaited<ReturnType<typeof captureBaseline>>;

export function planWaves(sources: readonly Source[]) {
  const priority = (row: Source) => row.device ? 2 : row.kind === 'smoke' && row.accounts === '1' ? 0 : 1;
  const sorted = sources.filter(row => row.inCohort).sort((a, b) =>
    priority(a) - priority(b) || (priority(a) > 0 ? byText(a.section, b.section) : 0) ||
    a.sourceOrder - b.sourceOrder || byText(a.sourceUuid, b.sourceUuid));
  const waves = [];
  for (let i = 0; i < sorted.length; i += 10) {
    waves.push({ waveId: waves.length + 1, sourceUuids: sorted.slice(i, i + 10).map(row => row.sourceUuid) });
  }
  return waves;
}

export function compareCampaignInput(baseline: Baseline, table: Snapshot) {
  const current = new Map(inputRows(table).map(row => [row.sourceUuid, row]));
  const original = new Set(baseline.sources.map(row => row.sourceUuid));
  const missingUuids: string[] = [];
  const changedRevisions: { sourceUuid: string; before: string; after: string }[] = [];
  const changedStatuses: typeof changedRevisions = [];
  for (const { sourceUuid, sourceRevision, status } of baseline.sources) {
    const row = current.get(sourceUuid);
    if (!row) { missingUuids.push(sourceUuid); continue; }
    if (sourceRevision !== row.sourceRevision) changedRevisions.push({ sourceUuid, before: sourceRevision, after: row.sourceRevision });
    if (status !== row.status) changedStatuses.push({ sourceUuid, before: status, after: row.status });
  }
  return { missingUuids, addedUuids: [...current.keys()].filter(uuid => !original.has(uuid)), changedRevisions, changedStatuses };
}

function missing(error: unknown) { return (error as NodeJS.ErrnoException)?.code === 'ENOENT'; }

async function exists(path: string) {
  try { await access(path); return true; }
  catch (error) { if (missing(error)) return false; throw error; }
}

// Жёсткая ссылка публикует целиком записанный файл, не заменяя исходное состояние при гонке двух стартов.
async function publishOnce(path: string, content: string) {
  const tmp = path + '.' + randomUUID() + '.tmp';
  await writeFile(tmp, content, { flag: 'wx', mode: 0o600 });
  try { await link(tmp, path); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  finally { await unlink(tmp); }
}

export async function initializeCampaign(directory: string, campaignId: string, capture: () => Promise<Baseline>) {
  await mkdir(directory, { mode: 0o700, recursive: true });
  const baselinePath = join(directory, 'baseline.json');
  const queuePath = join(directory, 'queue.json');
  const journalPath = join(directory, 'journal.jsonl');
  let stored: string;
  try { stored = await readFile(baselinePath, 'utf8'); }
  catch (error) {
    if (!missing(error)) throw error;
    // Если ведомость исчезла после начала кампании, новый снимок может изменить её состав.
    if (!(await exists(queuePath) || await exists(journalPath))) {
      const candidate = await capture();
      if (candidate.campaignId !== campaignId) throw Error('Исходные данные принадлежат другой кампании.');
      await publishOnce(baselinePath, JSON.stringify(candidate, null, 2) + '\n');
    }
    stored = await readFile(baselinePath, 'utf8');
  }
  const baseline = JSON.parse(stored) as Baseline;
  if (baseline.version !== 1 || baseline.campaignId !== campaignId) throw Error('Другая версия или идентификатор исходной ведомости.');
  const queue = { version: 1, campaignId, baselineSha256: digest(baseline), waves: planWaves(baseline.sources) };
  const event = { event: 'baseline-created', campaignId, exportedAt: baseline.exportedAt, mode: baseline.provenance.mode,
    baselineSha256: queue.baselineSha256, queueSha256: digest(queue) };
  // При прерывании дописываем отсутствующие производные файлы из уже принятого baseline.
  await publishOnce(queuePath, JSON.stringify(queue, null, 2) + '\n');
  if (!isDeepStrictEqual(JSON.parse(await readFile(queuePath, 'utf8')), queue)) throw Error('Очередь не совпадает с исходной ведомостью.');
  await publishOnce(journalPath, JSON.stringify(event) + '\n');
  if (!isDeepStrictEqual(JSON.parse((await readFile(journalPath, 'utf8')).split('\n')[0]), event))
    throw Error('Первоначальная запись журнала расходится с исходной ведомостью.');
  return { baseline, queue };
}
