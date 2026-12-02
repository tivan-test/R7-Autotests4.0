import { DOC, isRowId, JuxtError, PROJECT, type DocumentId, type Row } from '../runner/juxt';
import { RunJuxt, sameReport, CurrentRowDeferred } from '../runner/juxt-run';
import { optionalManualId, type Snapshot } from '../runner/safe-export';
import { assertCampaignEnabled } from './creation-pause';

export const fields = {
  status: '5j51xgabyupmw9u39av', feedback: 'flex1n2pcs6mw9u3c10', links: 'r7_coverage_smoke',
  id: 'fy4l1j3kzmmw9tn5l8', git: 'mo5gkvrwgsgmw9tq2sj', at: 'bs7lyrjmz0mmw9tpbvj',
} as const;
export const authors = ['Вид', 'Раздел', 'Описание', 'Предусловие', 'Шаги воспроизведения', 'Ожидание',
  'Постусловие', 'Кол-во Требуемых Аккаунтов', 'Автор'] as const;
export const field = (table: Snapshot, name: string) => {
  const columns = table.schema.columns.filter(c => c.name === name);
  if (columns.length !== 1) throw Error('Неоднозначный столбец ' + name);
  return columns[0].id;
};
const inputWrites: readonly string[] = [fields.status, fields.feedback, fields.links];

export class CampaignJuxt extends RunJuxt {
  private readonly positions = new WeakMap<Snapshot,Map<string,number>>();
  private readonly projections = new WeakMap<Snapshot, string[]>();

  private async checkTable(table: Snapshot) {
    const live = await this.call<{columns: Snapshot['schema']['columns']}>('datatable_get_schema', { documentId: table.documentId });
    const manualId = table.documentId === DOC.input ? optionalManualId(table.schema.columns) : undefined;
    const liveManualId = table.documentId === DOC.input ? optionalManualId(live.columns) : undefined;
    const projection: string[] = [];
    for (const col of table.schema.columns) {
      const now = live.columns.find(c => c.id === col.id);
      if (col.id === manualId && !now && liveManualId === undefined &&
          table.rows.every(row => row.data[col.id] == null || row.data[col.id] === '')) continue;
      if (now?.name !== col.name || now?.type !== col.type ||
        (col.id === fields.links && (now.referenceMultiple !== true || now.referenceDocumentId !== DOC.webPc || now.referenceDisplayColumnId !== fields.id)))
        throw Error('Изменилась схема Juxt: ' + col.name);
      projection.push(col.id);
    }
    return projection;
  }

  async checkTables(tables: { input: Snapshot; webPc: Snapshot }) {
    for (const table of [tables.input, tables.webPc]) {
      this.projections.delete(table);
      this.projections.set(table, await this.checkTable(table));
    }
  }
  async readTable(table: Snapshot) {
    return this.rows(table.documentId, this.projections.get(table) ?? await this.checkTable(table));
  }
  async readRow(table: Snapshot, uuid: string): Promise<Row> {
    const input = table.documentId === DOC.input;
    let positions = input ? this.positions.get(table) : undefined;
    if (input && !positions) {
      positions = new Map(table.rows.map((row,index) => [row.id,index]));
      this.positions.set(table,positions);
    }
    const offset = positions?.get(uuid);
    const record = (row: Row) => {
      if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data))
        throw new JuxtError('Таблица '+table.documentId+': некорректные данные строки на странице.');
      return row;
    };
    if (offset !== undefined) {
      const columns = this.projections.get(table) ?? await this.checkTable(table);
      const page = await this.call<{documentId?:number;offset?:number;limit?:number;rows:Row[];total?:number;totalCount?:number;hasMore?:boolean}>(
        'datatable_get_rows',{documentId:table.documentId,offset,limit:1,columns:JSON.stringify(columns)});
      const count = page?.total ?? page?.totalCount;
      if (!Array.isArray(page?.rows) || page.rows.length > 1 ||
          (page.documentId !== undefined && page.documentId !== table.documentId) ||
          (page.offset !== undefined && page.offset !== offset) || (page.limit !== undefined && page.limit !== 1) ||
          (page.hasMore !== undefined && typeof page.hasMore !== 'boolean') ||
          (count !== undefined && (!Number.isSafeInteger(count) || count < 0 || (page.rows.length && offset >= count))) ||
          (page.total !== undefined && page.totalCount !== undefined && page.total !== page.totalCount) ||
          (count !== undefined && page.rows.length === 1 && page.hasMore !== undefined && page.hasMore !== (offset + 1 < count)) ||
          (page.rows.length && !isRowId(page.rows[0]?.id)))
        throw new JuxtError('Таблица '+table.documentId+': некорректная страница offset='+offset+'.');
      const row = page.rows[0];
      if (row) record(row);
      if (row?.id === uuid && page.documentId === table.documentId && page.offset === offset && page.limit === 1) return row;
    }
    const rows = await this.readTable(table);
    if (input) this.positions.set(table,new Map(rows.map((row,index) => [row.id,index])));
    const row = rows.find(r => r.id === uuid);
    if (!row) throw new CurrentRowDeferred('Строка отсутствует: '+uuid);
    return input ? record(row) : row;
  }
  async patch(documentId: DocumentId, uuid: string, data: Row['data']) {
    const allowed = documentId === DOC.input ? inputWrites : [fields.git] as readonly string[];
    if (!isRowId(uuid) || !Object.keys(data).length || Object.keys(data).some(k => !allowed.includes(k)))
      throw Error('Недопустимые колонки обновления кампании.');
    await this.requestTool('datatable_update_row', { documentId, rowId: uuid, data });
  }
  async updateRegistryAuthors(table: Snapshot, uuid: string, data: Row['data']) {
    const allowed = authors.map(name => field(table, name));
    if (table.documentId !== DOC.webPc || !isRowId(uuid) || !Object.keys(data).length ||
        Object.entries(data).some(([key,value]) => !allowed.includes(key) || typeof value !== 'string'))
      throw Error('Недопустимые поля уточнения авторского сценария.');
    await this.requestTool('datatable_update_row', { documentId:DOC.webPc, rowId:uuid, data });
  }
  async createRegistry(table: Snapshot, data: Row['data']) {
    assertCampaignEnabled();
    const required = [fields.id, ...authors.map(name => field(table, name))];
    if (table.documentId !== DOC.webPc || required.length !== Object.keys(data).length ||
      required.some(id => typeof data[id] !== 'string')) throw Error('Неверные поля регистрации.');
    const answer = await this.requestTool<{rowId?: string; id?: string; rowIds?: string[]; row?: Row}>(
      'datatable_create_row', { documentId: DOC.webPc, data });
    const id = answer.rowIds?.[0] ?? answer.rowId ?? answer.row?.id ?? answer.id;
    if (id !== undefined && !isRowId(id)) throw Error('Сервер вернул неверный UUID записи.');
    return id;
  }
  async findAgent(name: string, operation: string, body: string) {
    const { nodes } = await this.requestTool<{nodes: {id: number; parentId: number; type: string; name: string}[]}>(
      'doc_tree', { project: PROJECT, rootDocumentId: 3299, types: ['document'], maxDepth: 1 });
    const matches = [];
    for (const doc of nodes.filter(n => n.parentId === 3299 && n.type === 'document' && n.name === name)) {
      const { markdown } = await this.requestTool<{markdown: string}>('doc_get_content', { documentId: doc.id });
      if (!markdown.split(/\r?\n/).some(line => line.trim() === 'Operation ID: ' + operation)) continue;
      if (!sameReport(markdown,body)) throw Error('В документе агента изменились доказательства.');
      matches.push(doc.id);
    }
    if (matches.length > 1) throw Error('Неоднозначный документ агента: ' + operation);
    return matches[0];
  }
  async createAgent(name: string, body: string) {
    const { documentId } = await this.requestTool<{documentId: number}>('doc_upsert', {
      project: PROJECT, parentId: 3299, type: 'document', format: 'markdown', name, body,
    });
    if (!Number.isSafeInteger(documentId) || documentId <= 0) throw Error('Нет ID созданного отчёта агента.');
    return documentId;
  }
}
