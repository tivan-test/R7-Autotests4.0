import { readFile } from 'node:fs/promises';
import { isRowId, PROJECT } from './juxt';
import { referenceLinks, type Snapshot, type SnapshotPair } from './safe-export';
import manifest from '../catalog/web-pc.json';

const coverage = 'r7_coverage_smoke';
const requiredIds = manifest.tests.map(test => test.id);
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

export async function verifyWebPcSnapshot({ input, webPc }: SnapshotPair) {
  const registryId = column(webPc, 'ID', 'text');
  const kind = column(webPc, 'Вид', 'select');
  const status = column(webPc, 'Фактический прогон', 'select');
  const checkedAt = column(webPc, 'Последняя проверка', 'datetime');
  const git = webPc.schema.columns.find(column => column.name === 'Git code');
  const registry = new Map(webPc.rows.map(row => [row.data[registryId], row]));
  const missing = requiredIds.filter(id => !registry.has(id));
  const extra = [...registry.keys()].filter(id => typeof id !== 'string' || !requiredIds.includes(id));
  if (missing.length || extra.length || registry.size !== webPc.rows.length) {
    throw Error(`Реестр 3282: отсутствуют [${missing.join(', ')}], лишние строки: ${extra.length}, повторяющихся ID: ${webPc.rows.length - registry.size}.`);
  }
  const statuses: Record<string, string> = {};
  for (const id of requiredIds) {
    const historical = manifest.tests.find(test => test.id === id);
    const row = registry.get(id)!;
    if (!historical || historical.registryRowId !== row.id) throw Error(`Таблица 3282: изменился исторический UUID ${id}.`);
    if (row.data[kind] !== 'smoke') throw Error(`Таблица 3282: ${id} должен иметь вид smoke.`);
    const outcome = row.data[status];
    if (outcome !== 'Работает' && outcome !== 'Упал') throw Error(`Таблица 3282: у ${id} нет фактического результата.`);
    if (typeof row.data[checkedAt] !== 'string' || !Number.isFinite(Date.parse(String(row.data[checkedAt])))) {
      throw Error(`Таблица 3282: у ${id} нет даты фактического прогона.`);
    }
    statuses[id] = outcome;
    if (git && !empty(row.data[git.id])) {
      const link = URL.parse(String(row.data[git.id]));
      const revision = link?.pathname.split('/')[4] ?? '';
      if (link?.origin !== 'https://github.com' || link.username || link.password ||
          !/^(?:main|[a-f\d]{40})$/.test(revision) ||
          link.pathname !== `/tivan-test/R7-Autotests4.0/blob/${revision}/${historical.file}`) {
        throw Error(`Таблица 3282: Git code у ${id} должен вести на файл этого теста.`);
      }
    }
  }

  const manualId = column(input, 'ID', 'text');
  const pre = column(input, 'Предусловие', 'multilineText');
  const post = column(input, 'Постусловие', 'multilineText');
  column(webPc, 'Предусловие', 'multilineText');
  column(webPc, 'Постусловие', 'multilineText');
  const autotest = column(input, 'Автотест', 'select');
  const feedback = column(input, 'Обратная связь от агента', 'multilineText');
  const byUuid = new Map(input.rows.map(row => [row.id, row]));
  const sourceUuids = new Set<string>();
  for (const id of manifest.tests.filter(test => test.role !== 'setup').map(test => test.id)) {
    const spec = manifest.tests.find(test => test.id === id);
    if (!spec) throw Error(`В каталоге тестов отсутствует ${id}.`);
    const sourceText = await readFile(new URL(spec.file, root), 'utf8');
    const uuid = /^\/\/ Источник:[^\r\n]*?строка ([\da-f-]+)\s*$/mi.exec(sourceText)?.[1];
    if (!isRowId(uuid) || sourceUuids.has(uuid)) throw Error(`${spec.file}: некорректный UUID в // Источник.`);
    sourceUuids.add(uuid);
    const source = byUuid.get(uuid);
    if (!source || source.data[autotest] !== 'Готово') throw Error(`Ввод 3288: для ${id} не найдена исходная строка со статусом «Готово».`);
    const links = referenceLinks(source.data[coverage]);
    if (links.length !== 1 || links[0].id !== registry.get(id)!.id || links[0].label !== id) {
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
    emptyManualIds: input.rows.filter(row => empty(row.data[manualId])).length,
    preText: input.rows.filter(row => !empty(row.data[pre]) && row.data[pre] !== 'нет').length,
    preNone: input.rows.filter(row => row.data[pre] === 'нет').length,
    post: input.rows.filter(row => !empty(row.data[post])).length,
    ready: input.rows.filter(row => row.data[autotest] === 'Готово').length,
    originalSources: sourceUuids.size,
    untouched: untouched.length,
    registry: registry.size,
  };
  return { counts, statuses };
}
