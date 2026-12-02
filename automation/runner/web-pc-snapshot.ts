import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PROJECT } from './juxt';
import { optionalManualId, referenceLinks, type Snapshot, type SnapshotPair } from './safe-export';
import manifest from '../catalog/web-pc.json';
import { sourceUuidFromSpec, validateCatalog, webPcTests } from '../catalog/entries';

const coverage = 'r7_coverage_smoke';
const historicalIds = new Set(manifest.tests.map(test => test.id));
const root = new URL('../../', import.meta.url);
const empty = (value: unknown) => value == null || value === '' || (Array.isArray(value) && !value.length);

function column(snapshot: Snapshot, name: string, type: string): string {
  const matches = snapshot.schema.columns.filter(column => column.name === name && column.type === type);
  if (matches.length !== 1) throw Error(`Таблица ${snapshot.documentId}: ожидался один столбец «${name}» типа ${type}.`);
  return matches[0].id;
}

function hasJournal(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const links = value.match(/https?:\/\/[^\s<>\[\]()]+/g) ?? [];
  return links.some(link => {
    try {
      const url = new URL(link.replaceAll('&amp;', '&'));
      return url.origin === 'https://juxtaboard.com' && url.pathname === `/projects/${PROJECT}/navigator` &&
        url.searchParams.get('explorerMode') === 'docs' && /^\d+$/.test(url.searchParams.get('docId') ?? '');
    } catch {
      return false;
    }
  });
}

export async function verifyWebPcSnapshot({ input, webPc }: SnapshotPair, requireRegistered = false) {
  validateCatalog();
  const registryId = column(webPc, 'ID', 'text');
  const kind = column(webPc, 'Вид', 'select');
  const status = column(webPc, 'Фактический прогон', 'select');
  const checkedAt = column(webPc, 'Последняя проверка', 'datetime');
  const git = webPc.schema.columns.find(column => column.name === 'Git code');
  const browserColumns = webPc.schema.columns.filter(col =>
    ['Chrome', 'Firefox', 'Safari', 'Edge', 'Yandex', 'WebKit', 'Chromium'].includes(col.name));
  if (browserColumns.some(col => col.type !== 'boolean') ||
      new Set(browserColumns.map(col => col.name)).size !== browserColumns.length ||
      new Set(webPc.schema.columns.map(col => col.id)).size !== webPc.schema.columns.length) {
    throw Error('Таблица 3282: неоднозначная схема браузерных колонок.');
  }
  // A pre-migration snapshot could not have received a current browser-only write.
  const currentBrowserSchema = ['WebKit', 'Chromium'].every(name => browserColumns.some(column => column.name === name));
  const registry = new Map(webPc.rows.map(row => [row.data[registryId], row]));
  const known = new Set(webPcTests.map(test => test.id));
  const missing = [...(requireRegistered ? known : historicalIds)].filter(id => !registry.has(id));
  const extra = [...registry.keys()].filter(id => typeof id !== 'string' || !known.has(id));
  if (missing.length || extra.length || registry.size !== webPc.rows.length) {
    throw Error(`Реестр 3282: отсутствуют [${missing.join(', ')}], лишние строки: ${extra.length}, повторяющихся ID: ${webPc.rows.length - registry.size}.`);
  }
  // Архивные снимки могут предшествовать регистрации новых строк.
  const present = webPcTests.filter(test => registry.has(test.id));
  const statuses: Record<string, string | null> = {};
  const withBrowserResult = new Set<string>();
  for (const { id, role, file, registryRowId } of present) {
    const row = registry.get(id)!;
    if (row.id !== registryRowId) throw Error(`Таблица 3282: изменился ${historicalIds.has(id) ? 'исторический ' : ''}UUID ${id}.`);
    const expectedKind = role === 'setup' ? 'smoke' : role;
    if (row.data[kind] !== expectedKind) throw Error(`Таблица 3282: ${id} должен иметь вид ${expectedKind}.`);
    const outcome = row.data[status];
    const date = row.data[checkedAt];
    const marks = browserColumns.map(col => row.data[col.id]).filter(value => !empty(value));
    if (marks.some(value => typeof value !== 'boolean')) throw Error(`Таблица 3282: неверная отметка браузера у ${id}.`);
    const canonicalMark = browserColumns.some(col => col.name !== 'Safari' && typeof row.data[col.id] === 'boolean');
    if (currentBrowserSchema && canonicalMark) withBrowserResult.add(id);
    if (!historicalIds.has(id) && empty(outcome) && empty(date) && (!marks.length || currentBrowserSchema && canonicalMark)) {
      statuses[id] = null;
    } else {
      if (outcome !== 'Работает' && outcome !== 'Упал') throw Error(`Таблица 3282: у ${id} нет фактического результата.`);
      if (typeof date !== 'string' || !Number.isFinite(Date.parse(date))) throw Error(`Таблица 3282: у ${id} нет даты фактического прогона.`);
      if (!historicalIds.has(id) && !marks.length) throw Error(`Таблица 3282: у ${id} нет отметки браузера.`);
      statuses[id] = outcome;
    }
    if (git && !empty(row.data[git.id])) {
      const link = URL.parse(String(row.data[git.id]));
      const revision = link?.pathname.split('/')[4] ?? '';
      if (link?.origin !== 'https://github.com' || link.username || link.password ||
          !/^(?:main|[a-f\d]{40})$/.test(revision) ||
          link.pathname !== `/tivan-test/R7-Autotests4.0/blob/${revision}/${file}`) {
        throw Error(`Таблица 3282: Git code у ${id} должен вести на файл этого теста.`);
      }
    }
  }

  const manualId = optionalManualId(input.schema.columns);
  const pre = column(input, 'Предусловие', 'multilineText');
  const post = column(input, 'Постусловие', 'multilineText');
  column(webPc, 'Предусловие', 'multilineText');
  column(webPc, 'Постусловие', 'multilineText');
  const autotest = column(input, 'Автотест', 'select');
  const feedback = column(input, 'Обратная связь от агента', 'multilineText');
  const manualKind = present.some(spec => !historicalIds.has(spec.id)) ? column(input, 'Вид', 'select') : undefined;
  const byUuid = new Map(input.rows.map(row => [row.id, row]));
  const sourceUuids = new Set<string>();
  for (const spec of present.filter(test => test.role !== 'setup')) {
    const { id, file } = spec;
    const sourceText = await readFile(new URL(file, root), 'utf8');
    const uuid = sourceUuidFromSpec(sourceText, file);
    if (sourceUuids.has(uuid) || (spec.sourceUuid !== undefined && (uuid !== spec.sourceUuid ||
        createHash('sha256').update(sourceText).digest('hex') !== spec.sourceSha256))) {
      throw Error(`${file}: UUID источника или SHA-256 расходится с каталогом.`);
    }
    sourceUuids.add(uuid);
    const source = byUuid.get(uuid);
    if (!source) throw Error(`Ввод 3288: для ${id} не найдена исходная строка ${uuid}.`);
    const historical = historicalIds.has(id);
    if (!historical && manualKind) {
      const requestedKind = source.data[manualKind];
      if (requestedKind !== 'auto' && requestedKind !== spec.role) throw Error(`Ввод 3288: вид исходной строки ${uuid} расходится с ${id} (${spec.role}).`);
      if (source.data[autotest] !== 'Готово') continue;
    }
    if (source.data[autotest] !== 'Готово' || statuses[id] === null && (historical || !withBrowserResult.has(id))) throw Error(`Ввод 3288: для ${id} нужны статус «Готово» и фактический результат.`);
    const links = referenceLinks(source.data[coverage]);
    if ((historical && links.length !== 1) || !links.some(link => link.id === spec.registryRowId && link.label === id)) {
      throw Error(`Ввод 3288: связь исходной строки ${uuid} с ${id} неверна.`);
    }
    if (!hasJournal(source.data[feedback])) throw Error(`Ввод 3288: в исходной строке ${uuid} отсутствует ссылка на журнал Juxt.`);
  }
  for (const row of input.rows) {
    for (const link of referenceLinks(row.data[coverage])) {
      if (link.label === 'SM-0000' || link.id !== registry.get(link.label)?.id) {
        throw Error(`Ввод 3288, ${row.id}: неверная ссылка на UUID ${link.id}.`);
      }
    }
  }

  const otherRows = input.rows.filter(row => !sourceUuids.has(row.id));
  const untouched = otherRows.filter(row => [autotest, coverage, feedback].every(id => empty(row.data[id])));
  const counts = {
    input: input.rows.length,
    emptyManualIds: manualId === undefined ? null : input.rows.filter(row => empty(row.data[manualId])).length,
    preText: input.rows.filter(row => !empty(row.data[pre]) && row.data[pre] !== 'нет').length,
    preNone: input.rows.filter(row => row.data[pre] === 'нет').length,
    post: input.rows.filter(row => !empty(row.data[post])).length,
    ready: input.rows.filter(row => row.data[autotest] === 'Готово').length,
    originalSources: manifest.tests.filter(test => test.role !== 'setup').length,
    untouched: untouched.length,
    registry: registry.size,
  };
  return { counts, statuses };
}
