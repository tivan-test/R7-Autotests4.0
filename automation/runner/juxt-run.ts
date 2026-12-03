import { isDeepStrictEqual } from 'node:util';
import type { BrowserId } from './browsers';
import { journalDocument, journalDocumentMarkdown } from './journal-document';
import { DOC, isRowId, Juxt, JuxtAccessDenied, PROJECT, type Row } from './juxt';

export const runsFolder = 3300;
// The run remains historical evidence when a current registry row cannot receive its result.
export class CurrentRowDeferred extends Error {
  constructor(message: string, readonly superseded = false) { super(message); }
}
const reportSpacing=(value:string)=>value.replace(/\r\n?/g,'\n')
  .replace(/(?<![!\\])\[(https?:\/\/[^\s[\]()<>\\]+)\]\(\1\)/g,'$1').replace(/\s+/g,' ').trim();
function matchesImported(actual: string, expected?: string | readonly string[]) {
  return (typeof expected === 'string' ? [expected] : expected ?? [])
    .some(body => reportSpacing(actual) === reportSpacing(body));
}
export function sameReport(actual: string, expected: string) {
  const literalDiff=/^\\- Expected {1,}- \d+\n\\\+ Received {1,}\+ \d+$/m.test(expected);
  const normalize=(value:string)=>reportSpacing(literalDiff ? value : value.replace(/^[*+] /gm,'- '));
  const readback=normalize(actual);
  if (readback===normalize(expected)) return true;
  // Decode exactly one layer of the escaping used for literal Runner fields.
  // Protected code, URL destinations and PNG bodies stay byte-for-byte intact.
  const rendered = expected.split('\n\n').map(block => {
    if (block.startsWith('![') && block.includes('](data:image/png;base64,') && block.endsWith(')')) return block;
    return block.replace(
      /(`+)[\s\S]*?\1|\]\((?:\\.|[^()\\\s]|\([^()]*\))*\)|https?:\/\/[^\s<>]+|\\[\\`*_\[\]!]|^\\[+-](?=\s|$)|&(?:amp|lt|gt);/gm,
      part => {
        if ((part==='\\+' || part==='\\-') && !literalDiff) return part;
        if (part.startsWith('\\')) return part.slice(1);
        if (part === '&amp;') return '&';
        if (part === '&lt;') return '<';
        if (part === '&gt;') return '>';
        return part;
      },
    );
  }).join('\n\n');
  return readback===normalize(rendered);
}
function matchesJournal(actual: string, expected: string, body?: string): boolean {
  if (sameReport(actual, expected)) return true;
  // Compare the exact serialization of the native document Runner sends.
  try {
    return reportSpacing(actual) === reportSpacing(journalDocumentMarkdown(body ?? journalDocument(expected)));
  } catch {
    return false;
  }
}
export const journalUrl = (id: number) => `https://juxtaboard.com/projects/${PROJECT}/navigator?explorerMode=docs&docId=${id}`;

// Only the result fields in the single web-pc registry are writable.
export const registryIdField = 'fy4l1j3kzmmw9tn5l8';
export const registryStatusField = 'qa94f4huiq8mw9toztj';
export const registryTimeField = 'bs7lyrjmz0mmw9tpbvj';
const idField = registryIdField, statusField = registryStatusField, timeField = registryTimeField;
const historicalBrowserFields = {
  chromium: ['Chrome', 'h9fp9cgh4vemwic8ta0'], firefox: ['Firefox', 'l80kuax8h4nmwic99l4'],
  webkit: ['Safari', 'zbh9mbaoyskmwic9xhn'], msedge: ['Edge', 'or803vmrspmwic9023'],
} as const;
export type HistoricalBrowser = keyof typeof historicalBrowserFields;
export type HistoricalRunUpdate = {
  id: string; uuid: string; at: string; browsers: Partial<Record<HistoricalBrowser, boolean>>;
};

const registryBrowserNames = {
  chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', webkit: 'Safari', yandex: 'Yandex',
} as const satisfies Record<Exclude<BrowserId, 'chromium'>, string>;
const knownBrowserIds: Partial<Record<BrowserId, string>> = {
  chrome: 'h9fp9cgh4vemwic8ta0', edge: 'or803vmrspmwic9023', firefox: 'l80kuax8h4nmwic99l4', yandex: 'yy3148d64krmwica4ul',
  webkit: 'zbh9mbaoyskmwic9xhn',
};
export const registryBrowserColumn = (id: BrowserId) => id === 'chromium' ? 'Chromium' : registryBrowserNames[id];
export type RegistrySchema = Record<Exclude<BrowserId, 'chromium'>, string> & { chromium?: string };
export type RegistryValues = Record<string, boolean | string | null>;
type RegistryTarget = { id: string; uuid: string };
export type RegistryRow = RegistryTarget & { values: RegistryValues; updatedAt?: string };
export type RunUpdate = RegistryTarget & {
  schema: RegistrySchema; before: RegistryRow; after: RegistryValues;
};

const browserIds = Object.keys(registryBrowserNames) as (keyof typeof registryBrowserNames)[];
const statusOptions = ['Работает', 'Упал'];
const gitCodeField = 'mo5gkvrwgsgmw9tq2sj';
// Existing 3282 fields must remain unavailable to schema-discovered browser IDs.
const protectedColumnIds = [
  idField, statusField, timeField, gitCodeField,
  'jpadt7uv7mdmwahnzgd', 'r228muidxb8mw9tnvgx', 'epp4ynu3fsmw9tny3c', 'ilyh9w71ybmw9tob5z',
  '4jsm4u9y4ogmw9to8gt', 'zrl9k8rg4i9mwuwtm0g', '5fpi74dde2lmw9top5m', '0oc17dwozfemwibxnod',
  '8nkhn0tpyblmwibzhk0', 'k5j9t8hfo6hmw9tprjs',
];
const columnId = (id: unknown): id is string => typeof id === 'string' && /^[a-z\d][a-z\d_-]*$/i.test(id);
function validColumnMap(value: unknown, browsers: readonly BrowserId[], known: Partial<Record<BrowserId, string>>,
  forbidden: readonly string[]): boolean {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== browsers.length) return false;
  const mapped = value as RegistrySchema;
  return browsers.every(id => Object.hasOwn(mapped, id) && columnId(mapped[id]) &&
    (known[id] === undefined || mapped[id] === known[id])) &&
    new Set([...Object.values(mapped), ...forbidden]).size === browsers.length + forbidden.length;
}

export function validRegistrySchema(value: unknown): value is RegistrySchema {
  return validColumnMap(value, browserIds, knownBrowserIds, protectedColumnIds);
}

export function validArchivedRegistrySchema(value: unknown): value is Record<BrowserId, string> {
  return validColumnMap(value, [...browserIds, 'chromium'], { ...knownBrowserIds, webkit: undefined },
    [...protectedColumnIds, historicalBrowserFields.webkit[1]]);
}

export function registryValue(column: string, value: unknown): RegistryValues[string] {
  if (value == null || value === '' && (column === timeField || column === statusField)) return null;
  if (column === timeField && typeof value === 'string' && Number.isFinite(Date.parse(value))) return new Date(value).toISOString();
  if (column === statusField && typeof value === 'string' && statusOptions.includes(value)) return value;
  if (column !== timeField && column !== statusField && typeof value === 'boolean') return value;
  throw new CurrentRowDeferred('Неподдерживаемое значение текущего реестра.');
}

export function matchesRegistryValues(row: RegistryRow, expected: RegistryValues) {
  return Object.entries(expected).every(([column, value]) => Object.hasOwn(row.values, column) && row.values[column] === value);
}

export class RunJuxt extends Juxt {
  async checkRegistry(): Promise<RegistrySchema> {
    type Column = { id: string; name: string; type: string; options?: unknown };
    const schema = await this.call<{ documentId: number; columns: Column[] }>(
      'datatable_get_schema', { documentId: DOC.webPc });
    const { documentId, columns } = schema;
    if (documentId !== DOC.webPc || !Array.isArray(columns) ||
        columns.some(col => !col || !columnId(col.id) || typeof col.name !== 'string' || !col.name.trim()) ||
        new Set(columns.map(col => col.id)).size !== columns.length ||
        new Set(columns.map(col => col.name.trim())).size !== columns.length) {
      throw new CurrentRowDeferred('Получена чужая или неоднозначная схема реестра 3282.');
    }
    const requireColumn = (name: string, type: string, id?: string) => {
      const col = columns.find(column => column.name === name);
      if (!col || col.type !== type || id !== undefined && col.id !== id)
        throw new CurrentRowDeferred(`Проверьте колонку «${name}» реестра web-pc.`);
      return col;
    };
    requireColumn('ID', 'text', idField);
    requireColumn('Последняя проверка', 'datetime', timeField);
    requireColumn('Safari', 'boolean', historicalBrowserFields.webkit[1]);
    requireColumn('Git code', 'url', gitCodeField);
    const status = requireColumn('Фактический прогон', 'select', statusField);
    if (!Array.isArray(status.options) || status.options.length !== statusOptions.length ||
        !statusOptions.every(value => (status.options as unknown[]).includes(value)))
      throw new CurrentRowDeferred('Изменились варианты колонки «Фактический прогон».');
    const mapped = Object.fromEntries(browserIds.map(browser =>
      [browser, requireColumn(registryBrowserColumn(browser), 'boolean', knownBrowserIds[browser]).id]));
    if (!validRegistrySchema(mapped)) throw new CurrentRowDeferred('Не подтверждены отдельные колонки браузеров.');
    return mapped;
  }

  async findReport(name: string, operationId: string, expectedBodies?: readonly string[], initialImported?:string | readonly string[], previousName?: string): Promise<number | undefined> {
    const { nodes } = await this.requestTool<{ nodes: { parentId: number; type: string; id: number; name: string }[] }>(
      'doc_tree', { project: PROJECT, rootDocumentId: runsFolder, maxDepth: 1, types: ['document'] });
    const matches: number[] = [];
    for (const node of nodes) {
      if (node.parentId !== runsFolder || node.type !== 'document' ||
          (node.name !== name && (previousName === undefined || node.name !== previousName))) continue;
      const { markdown } = await this.requestTool<{ markdown: string }>('doc_get_content', { documentId: node.id });
      if (!markdown.split(/\r?\n/).some(line => line.trim() === 'Operation ID: ' + operationId)) continue;
      if (expectedBodies && !expectedBodies.some(body=>matchesJournal(markdown,body)) && !matchesImported(markdown,initialImported)) throw Error('Изменилось содержимое журнала Runner '+operationId);
      matches.push(node.id);
    }
    if (matches.length > 1) throw Error(`В папке прогонов найдено несколько отчётов операции ${operationId}.`);
    return matches[0];
  }

  async createReport(name: string, body: string) {
    const { documentId } = await this.requestTool<{ documentId: number }>('doc_upsert', {
      project: PROJECT, type: 'document', parentId: runsFolder, name, body: journalDocument(body), format: 'pmjson',
    });
    if (!Number.isSafeInteger(documentId) || documentId <= 0) throw Error('Juxt не подтвердил ID документа.');
    return documentId;
  }

  async completeReportImages(documentId: number, operationId: string, text: string, illustrated: string, body: string, legacyText?: string, initialImported?:string | readonly string[], previousBodies: readonly string[] = []) {
    const meta = await this.requestTool<{ parentId: number; type: string; isPublished: boolean; portalExposed: boolean; publicUrl: string | null }>(
      'doc_get', { documentId });
    if (meta.parentId !== runsFolder || meta.type !== 'document' || meta.isPublished !== false ||
        meta.portalExposed !== false || meta.publicUrl !== null) throw Error('Вложить PNG можно только в закрытый документ папки прогонов.');
    const read = async () => (await this.requestTool<{ markdown: string }>('doc_get_content', { documentId })).markdown;
    const current = await read();
    if (!current.split(/\r?\n/).some(line => line.trim() === 'Operation ID: ' + operationId)) throw Error('Документ принадлежит другому прогону.');
    const pngLinks = (s: string) => s.match(/!\[[^\]\n]*\]\(data:image\/png;base64,[A-Za-z0-9+/=]+\)/g) ?? [];
    const expected = pngLinks(illustrated);
    const matches = (s: string) => {
      const actual = pngLinks(s);
      return actual.length === expected.length && expected.every((url, index) => url === actual[index]) && matchesJournal(s, illustrated, body);
    };
    if (matches(current)) return;
    if (!matchesJournal(current, text) && !previousBodies.some(previous => matchesJournal(current, previous)) && (legacyText === undefined || !matchesJournal(current, legacyText)) &&
        !matchesImported(current,initialImported)) throw Error('Текст журнала изменился. Вложения сохранены локально.');
    await this.requestTool('doc_upsert', { project: PROJECT, documentId, body, format: 'pmjson' });
    if (!matches(await read())) throw Error('Juxt не подтвердил изображения в журнале. Исходные PNG сохранены локально.');
  }

  private async registryRows(id:string, columns:string[], historical = false):Promise<Row[]> {
    type Page={documentId?:number;offset?:number;limit?:number;hasMore?:boolean;total?:number;totalCount?:number;rows:Row[]};
    let page:Page | undefined;
    try {
      page=await this.call<Page>('datatable_get_rows',{documentId:DOC.webPc,offset:0,limit:2,columns:JSON.stringify(columns),
        filters:JSON.stringify([{columnId:idField,operator:'equals',value:id}])});
    } catch(error) {
      if(error instanceof JuxtAccessDenied) throw error;
      // Older Juxt deployments can reject filtered reads. The full read still enforces UUID and uniqueness.
    }
    const rows = page?.rows;
    if (page?.documentId === DOC.webPc && page.offset === 0 && page.limit === 2 && page.hasMore === false &&
        Array.isArray(rows) && rows.length > 0 && rows.length <= 2 &&
        (page.total === undefined || page.total === rows.length) &&
        (page.totalCount === undefined || page.totalCount === rows.length)) {
      const complete = rows.every(row => isRowId(row?.id) && row.data && typeof row.data === 'object' &&
        !Array.isArray(row.data) && row.data[idField] === id &&
        (!historical || typeof row.data[timeField] === 'string' && Number.isFinite(Date.parse(row.data[timeField]))) &&
        Object.keys(row.data).length === columns.length && columns.every(column => Object.hasOwn(row.data,column)));
      if (complete && new Set(rows.map(row => row.id.toLowerCase())).size === rows.length) return rows;
    }
    return this.rows(DOC.webPc,columns);
  }

  async inspectHistoricalResult(update: HistoricalRunUpdate, inheritedBrowsers?:HistoricalRunUpdate['browsers']) {
    const columns=historicalResultFields(update);
    for (const [name,value] of Object.entries(inheritedBrowsers ?? {})) {
      if (!Object.hasOwn(historicalBrowserFields,name) || typeof value!=='boolean') throw Error('Некорректные факты матрицы.');
      columns[historicalBrowserFields[name as HistoricalBrowser][1]]=value;
    }
    const rows=await this.registryRows(update.id,[idField,...Object.keys(columns)], true);
    const matches=rows.filter(row=>row.data[idField]===update.id);
    if (matches.length!==1 || matches[0].id!==update.uuid) throw new CurrentRowDeferred('Расходятся ID и UUID '+update.id);
    const data=matches[0].data;
    const time=data[timeField];
    const epoch=time == null || time==='' ? -Infinity : Date.parse(String(time));
    if (Number.isNaN(epoch)) throw new CurrentRowDeferred('Некорректная дата в реестре '+update.id);
    if (epoch>Date.parse(update.at)) return 'newer';
    return Object.entries(columns).every(([id,value])=>id===timeField ? epoch===Date.parse(update.at) : data[id]===value)
      ? 'confirmed' : 'pending';
  }

  async inspectResult(target: RegistryTarget, schema: RegistrySchema): Promise<RegistryRow> {
    if (!isRowId(target.uuid) || !/^(SM|RG)-\d{4}$/.test(target.id) || !validRegistrySchema(schema))
      throw new CurrentRowDeferred('Не подтверждена идентичность теста или колонок реестра.');
    const fields = [timeField, statusField, ...Object.values(schema)];
    const rows = await this.registryRows(target.id, [idField, ...fields]);
    const matches = rows.filter(row => row?.data?.[idField] === target.id);
    if (matches.length !== 1 || matches[0].id !== target.uuid) throw new CurrentRowDeferred('Расходятся ID и UUID ' + target.id);
    const { data, updatedAt } = matches[0];
    if (updatedAt !== undefined && (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))))
      throw new CurrentRowDeferred('Некорректная редакция строки реестра ' + target.id);
    return { id: target.id, uuid: target.uuid, values: Object.fromEntries(fields.map(key => [key, registryValue(key, data[key])])),
      ...(updatedAt !== undefined && { updatedAt }) };
  }

  async record(update: RunUpdate, guard?: () => Promise<void>, beforeSend?: () => void): Promise<RegistryRow> {
    const { schema, before, after } = update;
    const patchColumns = Object.keys(after);
    const present = new Set(Object.values(schema));
    if (update.id !== before.id || update.uuid !== before.uuid || !patchColumns.some(key => present.has(key)) ||
        patchColumns.includes(timeField) !== patchColumns.includes(statusField) ||
        patchColumns.some(key => present.has(key) ? typeof after[key] !== 'boolean'
          : key !== timeField && key !== statusField || after[key] === null || registryValue(key, after[key]) !== after[key]))
      throw new CurrentRowDeferred('Недопустимый набор полей PATCH обновления Runner.');
    await guard?.();
    if (!isDeepStrictEqual(await this.checkRegistry(), schema)) throw new CurrentRowDeferred('Изменились ID браузерных колонок.');
    const latest = await this.inspectResult(update, schema);
    if (!isDeepStrictEqual(latest, before)) throw new CurrentRowDeferred('Строка изменилась перед записью ' + update.id);
    beforeSend?.();
    // Juxt has no conditional update. An external edit can still race the final read and PATCH.
    await this.requestTool('datatable_update_row', { documentId: DOC.webPc, rowId: update.uuid, data: after });
    const readback = await this.inspectResult(update, schema);
    await guard?.();
    if (!matchesRegistryValues(readback, { ...before.values, ...after }))
      throw new CurrentRowDeferred('Juxt не подтвердил результат ' + update.id + ' при перечитывании.');
    return readback;
  }
}

function historicalResultFields(update: HistoricalRunUpdate) {
  if (!isRowId(update.uuid) || !/^(SM|RG)-\d{4}$/.test(update.id) || !Number.isFinite(Date.parse(update.at))) {
    throw Error('Не подтверждена идентичность теста или время попытки.');
  }
  const fields: Record<string, string | boolean> = {
    [timeField]: update.at, [statusField]: Object.values(update.browsers).every(Boolean) ? 'Работает' : 'Упал',
  };
  for (const [browser, passed] of Object.entries(update.browsers)) {
    if (!Object.hasOwn(historicalBrowserFields, browser) || typeof passed !== 'boolean') throw Error('Некорректный браузер прогона.');
    fields[historicalBrowserFields[browser as HistoricalBrowser][1]] = passed;
  }
  return fields;
}
