import { DOC, isRowId, Juxt, PROJECT } from './juxt';

export const runsFolder = 3300;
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

  async findReport(name: string, operationId: string): Promise<number | undefined> {
    const { nodes } = await this.requestTool<{ nodes: { parentId: number; type: string; id: number; name: string }[] }>(
      'doc_tree', { project: PROJECT, rootDocumentId: runsFolder, maxDepth: 1, types: ['document'] });
    const matches: number[] = [];
    for (const node of nodes) {
      if (node.parentId !== runsFolder || node.type !== 'document' || node.name !== name) continue;
      const { markdown } = await this.requestTool<{ markdown: string }>('doc_get_content', { documentId: node.id });
      if (markdown.split(/\r?\n/).some(line => line.trim() === 'Operation ID: ' + operationId)) matches.push(node.id);
    }
    if (matches.length > 1) throw Error(`В папке прогонов найдено несколько отчётов операции ${operationId}.`);
    return matches[0];
  }

  async createReport(name: string, body: string) {
    const { documentId } = await this.requestTool<{ documentId: number }>('doc_upsert', {
      project: PROJECT, type: 'document', parentId: runsFolder, name, body, format: 'markdown',
    });
    if (!Number.isSafeInteger(documentId) || documentId <= 0) throw Error('Juxt не подтвердил ID документа.');
    return documentId;
  }

  async completeReportImages(documentId: number, operationId: string, text: string, illustrated: string, body: string) {
    const meta = await this.requestTool<{ parentId: number; type: string; isPublished: boolean; portalExposed: boolean; publicUrl: string | null }>(
      'doc_get', { documentId });
    if (meta.parentId !== runsFolder || meta.type !== 'document' || meta.isPublished !== false ||
        meta.portalExposed !== false || meta.publicUrl !== null) throw Error('Вложить PNG можно только в закрытый документ папки прогонов.');
    const read = async () => (await this.requestTool<{ markdown: string }>('doc_get_content', { documentId })).markdown;
    const current = await read();
    if (!current.split(/\r?\n/).some(line => line.trim() === 'Operation ID: ' + operationId)) throw Error('Документ принадлежит другому прогону.');
    const pngLinks = (s: string) => s.match(/!\[[^\]\n]*\]\(data:image\/png;base64,[A-Za-z0-9+/=]+\)/g) ?? [];
    const expected = pngLinks(illustrated);
    if (!expected.length) throw Error('В отчёте не найдено ожидаемых вложений PNG.');
    const matches = (s: string) => {
      const actual = pngLinks(s);
      return actual.length === expected.length && expected.every((url, index) => url === actual[index]);
    };
    if (matches(current)) return;
    const prose = (s: string) => s.replace(/\r\n/g, '\n').trim();
    if (prose(current) !== prose(text)) throw Error('Текст журнала изменился. Вложения сохранены локально.');
    await this.requestTool('doc_upsert', { project: PROJECT, documentId, body, format: 'pmjson' });
    if (!matches(await read())) throw Error('Juxt не подтвердил изображения в журнале. Исходные PNG сохранены локально.');
  }

  async record(update: RunUpdate): Promise<'confirmed' | 'newer'> {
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
    const read = async () => {
      const rows = await this.rows(DOC.webPc, [idField, ...Object.keys(fields)]);
      const matches = rows.filter(row => row.data[idField] === update.id);
      if (matches.length !== 1 || matches[0].id !== update.uuid) throw Error(`Реестр web-pc: ID и UUID строки ${update.id} не совпадают.`);
      return matches[0].data;
    };
    const state = (data: Record<string, unknown>) => {
      const time = data[timeField];
      const previous = time == null || time === '' ? -Infinity : Date.parse(String(time));
      if (Number.isNaN(previous)) throw Error(`Некорректная дата в реестре у ${update.id}.`);
      if (previous > Date.parse(update.at)) return 'newer';
      return Object.entries(fields).every(([key, value]) => key === timeField
        ? previous === Date.parse(update.at) : data[key] === value) ? 'confirmed' : 'pending';
    };
    const before = state(await read());
    if (before !== 'pending') return before;
    await this.requestTool('datatable_update_row', { documentId: DOC.webPc, rowId: update.uuid, data: fields });
    const after = state(await read());
    if (after === 'pending') throw Error(`Juxt не подтвердил результат ${update.id} при перечитывании.`);
    return after;
  }
}
