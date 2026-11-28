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
const idField = 'fy4l1j3kzmmw9tn5l8';
const statusField = 'qa94f4huiq8mw9toztj';
const timeField = 'bs7lyrjmz0mmw9tpbvj';
const browserFields = {
  chromium: ['Chrome', 'h9fp9cgh4vemwic8ta0'], firefox: ['Firefox', 'l80kuax8h4nmwic99l4'],
  webkit: ['Safari', 'zbh9mbaoyskmwic9xhn'], msedge: ['Edge', 'or803vmrspmwic9023'],
} as const;
export type Browser = keyof typeof browserFields;
export type RunUpdate = {
  id: string; uuid: string; at: string; browsers: Partial<Record<Browser, boolean>>;
};

export class RunJuxt extends Juxt {
  async checkRegistry() {
    const { columns } = await this.call<{ columns: { id: string; name: string; type: string }[] }>(
      'datatable_get_schema', { documentId: DOC.webPc });
    const required = [[idField, 'ID', 'text'], [timeField, 'Последняя проверка', 'datetime'],
      [statusField, 'Фактический прогон', 'select'], ...Object.values(browserFields).map(([name, id]) => [id, name, 'boolean'])];
    for (const [id, name, type] of required) {
      if (!columns.some(c => c.id === id && c.name === name && c.type === type)) throw Error(`Проверьте колонку «${name}» реестра web-pc.`);
    }
  }

  async findReport(name: string, operationId: string, expectedBodies?: readonly string[], initialImported?:string | readonly string[]): Promise<number | undefined> {
    const { nodes } = await this.requestTool<{ nodes: { parentId: number; type: string; id: number; name: string }[] }>(
      'doc_tree', { project: PROJECT, rootDocumentId: runsFolder, maxDepth: 1, types: ['document'] });
    const matches: number[] = [];
    for (const node of nodes) {
      if (node.parentId !== runsFolder || node.type !== 'document' || node.name !== name) continue;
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

  private async registryRows(id:string, columns:string[]):Promise<Row[]> {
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
        typeof row.data[timeField] === 'string' && Number.isFinite(Date.parse(row.data[timeField])) &&
        Object.keys(row.data).length === columns.length && columns.every(column => Object.hasOwn(row.data,column)));
      if (complete && new Set(rows.map(row => row.id.toLowerCase())).size === rows.length) return rows;
    }
    return this.rows(DOC.webPc,columns);
  }

  async inspectResult(update: RunUpdate, inheritedBrowsers?:RunUpdate['browsers']) {
    const columns=resultFields(update);
    for (const [name,value] of Object.entries(inheritedBrowsers ?? {})) {
      if (!Object.hasOwn(browserFields,name) || typeof value!=='boolean') throw Error('Некорректные факты матрицы.');
      columns[browserFields[name as Browser][1]]=value;
    }
    const rows=await this.registryRows(update.id,[idField,...Object.keys(columns)]);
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

  async record(update: RunUpdate, guard?: () => Promise<void>): Promise<'confirmed' | 'newer'> {
    const before=await this.inspectResult(update);
    if (before!=='pending') return before;
    if (guard) {
      await guard();
      const latest=await this.inspectResult(update);
      if (latest!=='pending') return latest;
    }
    await this.requestTool('datatable_update_row', {documentId:DOC.webPc,rowId:update.uuid,data:resultFields(update)});
    const after=await this.inspectResult(update);
    await guard?.();
    if (after==='pending') throw new CurrentRowDeferred('Juxt не подтвердил результат '+update.id+' при перечитывании.');
    return after;
  }
}

function resultFields(update: RunUpdate) {
  if (!isRowId(update.uuid) || !/^(SM|RG)-\d{4}$/.test(update.id) || !Number.isFinite(Date.parse(update.at))) {
    throw Error('Не подтверждена идентичность теста или время попытки.');
  }
  const fields: Record<string, string | boolean> = {
    [timeField]: update.at, [statusField]: Object.values(update.browsers).every(Boolean) ? 'Работает' : 'Упал',
  };
  for (const [browser, passed] of Object.entries(update.browsers)) {
    if (!Object.hasOwn(browserFields, browser) || typeof passed !== 'boolean') throw Error('Некорректный браузер прогона.');
    fields[browserFields[browser as Browser][1]] = passed;
  }
  return fields;
}
