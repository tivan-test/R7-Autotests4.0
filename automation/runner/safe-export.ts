import { DOC, PROJECT, isRowId, type DocumentId, type Row } from './juxt';
import { redactor } from './export-redaction';

const fieldTypes = ['text', 'multilineText', 'select', 'datetime', 'boolean', 'reference', 'url', 'documents', 'files', 'imageList'] as const;
type Column = Record<string, unknown> & { id: string; name: string; type: typeof fieldTypes[number] };
export type Snapshot = {
  project: typeof PROJECT; documentId: DocumentId; exportedAt: string;
  schema: { columns: Column[] }; rows: Row[];
};

export type SnapshotPair = { input: Snapshot; webPc: Snapshot };

// В старых выгрузках Ввода это дополнительный текстовый столбец. Ключ строки — row.id.
export function optionalManualId(columns: Column[]): string | undefined {
  const matches = columns.filter(column => column.name === 'ID' || column.id === 't4c4ipe5tomwv03kcs');
  if (matches.length > 1 || matches.some(column => column.name !== 'ID' || column.type !== 'text')) {
    throw Error('Таблица 3288: ручной ID должен быть единственным текстовым столбцом с этим именем.');
  }
  return matches[0]?.id;
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function schemaColumns(documentId: DocumentId, columns: unknown): Column[] {
  if (!Array.isArray(columns) || !columns.length) throw Error(`Таблица ${documentId}: отсутствует схема.`);
  const ids = new Set<string>();
  for (const column of columns) {
    if (!object(column) || typeof column.id !== 'string' || !column.id || ids.has(column.id) ||
        typeof column.name !== 'string' || !column.name.trim()) {
      throw Error(`Таблица ${documentId}: некорректный или повторный столбец.`);
    }
    if (!fieldTypes.some(type => type === column.type)) {
      throw Error(`Таблица ${documentId}: неподдержанный тип столбца «${column.name}» (${column.id}).`);
    }
    ids.add(column.id);
  }
  for (const name of ['Предусловие', 'Постусловие']) {
    if (columns.filter(column => column.name === name && column.type === 'multilineText').length !== 1) {
      throw Error(`Таблица ${documentId}: нужен многострочный столбец «${name}».`);
    }
  }
  return columns as Column[];
}

export function referenceLinks(value: unknown): { id: string; label: string }[] {
  if (value == null) return [];
  const links: unknown[] = Array.isArray(value) ? value : [value];
  if (!links.every(link => object(link) && Object.keys(link).length === 2 && isRowId(link.id) && typeof link.label === 'string')) {
    throw Error('Некорректное значение ссылки.');
  }
  const typed = links as { id: string; label: string }[];
  if (new Set(typed.map(link => link.id.toLowerCase())).size !== typed.length) throw Error('Повтор UUID в ссылке.');
  return typed;
}

export type DocumentLink = { documentId: number; name: string; type: 'document'; link?: boolean };
export function documentLinks(value: unknown): DocumentLink[] {
  if (value == null) return [];
  if (!Array.isArray(value) || !value.every(link => object(link) &&
      Object.keys(link).every(key => ['documentId', 'name', 'type', 'link'].includes(key)) &&
      (!Object.hasOwn(link, 'link') || typeof link.link === 'boolean') &&
      typeof link.documentId === 'number' && Number.isSafeInteger(link.documentId) && link.documentId > 0 &&
      typeof link.name === 'string' && link.name.trim().length > 0 && link.type === 'document') ||
      new Set(value.map(link => link.documentId)).size !== value.length) throw Error('Некорректная ссылка на документ.');
  return value;
}

type AttachmentKind = 'files' | 'imageList';
type Attachment = Record<string, string | number> & { url: string };
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function attachmentUrl(value: unknown): string {
  const invalid = () => Error('Некорректная ссылка вложения.');
  if (!nonempty(value) || /[\u0000-\u0020\u007f\\]/.test(value)) throw invalid();
  const relative = value.startsWith('/') && !value.startsWith('//');
  if (!relative && !/^https?:\/\//i.test(value)) throw invalid();
  let url: URL;
  let path: string;
  try {
    url = new URL(value, 'https://juxtaboard.com');
    path = decodeURIComponent(url.pathname);
  } catch { throw invalid(); }
  if (!['http:', 'https:'].includes(url.protocol) || relative && (url.origin !== 'https://juxtaboard.com' ||
      url.pathname.startsWith('//') || path.startsWith('//')) || /[\u0000-\u001f\u007f\\]/.test(path) ||
      /^\/(?:Users|home|root|private|tmp|var|etc|Volumes|Applications|Library)(?:\/|$)/i.test(path)) throw invalid();
  // Juxt may return a temporary capability in ?t=; signed storage URLs use other
  // query keys. A snapshot retains the object path, never a download credential.
  url.search = ''; url.hash = ''; url.username = ''; url.password = '';
  return relative ? url.pathname : url.href;
}

function attachmentReferences(value: unknown, kind: AttachmentKind): Attachment[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw Error('Некорректные метаданные вложения.');
  const allowed = kind === 'files' ? ['guid', 'url', 'name', 'mimeType', 'size'] : ['url', 'thumb'];
  for (const item of value) {
    if (!object(item) || Object.keys(item).some(key => !allowed.includes(key)) ||
        kind === 'files' && (!nonempty(item.guid) || !nonempty(item.name) || /[\\/\u0000-\u001f\u007f]/.test(item.name) ||
          !nonempty(item.mimeType) || !Number.isSafeInteger(item.size) || Number(item.size) < 0))
      throw Error('Некорректные метаданные вложения.');
    attachmentUrl(item.url);
    if (Object.hasOwn(item, 'thumb')) attachmentUrl(item.thumb);
  }
  return value;
}

const timestamp = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(value) &&
  Number.isFinite(Date.parse(value));

export function makeSnapshot(documentId: DocumentId, columns: unknown, rows: unknown, exportedAt: unknown,
  secretValues: readonly string[] = [], sanitize = true): Snapshot {
  const clean = sanitize ? redactor(secretValues) : (value: string) => value;
  const cleanAttachment = sanitize ? redactor(secretValues, { preserveAttachmentReferences: true }) : (value: string) => value;
  if (!timestamp(exportedAt)) throw Error(`Таблица ${documentId}: неверное время экспорта.`);
  const schema = schemaColumns(documentId, columns);
  if (!Array.isArray(rows) || !rows.length) throw Error(`Таблица ${documentId}: нет строк среза.`);
  const seen = new Set<string>();
  const cleanRows = rows.map((row): Row => {
    if (!object(row) || !isRowId(row.id) || !object(row.data) || seen.has(row.id.toLowerCase())) {
      throw Error(`Таблица ${documentId}: некорректный или повторный UUID/данные строки.`);
    }
    seen.add(row.id.toLowerCase());
    const data = Object.fromEntries(Object.entries(row.data).map(([id, value]) => {
      const column = schema.find(column => column.id === id);
      if (!column) throw Error(`Таблица ${documentId}: отсутствует колонка ${id} в схеме.`);
      if (value === null) return [id, null];
      if (column.type === 'boolean' && typeof value === 'boolean') return [id, value];
      if (column.type === 'documents') {
        const links = documentLinks(value).map(link => {
          const name = clean(link.name);
          return { ...link, name: name.trim() ? name : '[REDACTED]' };
        });
        return [id, links];
      }
      if (column.type === 'files' || column.type === 'imageList') {
        const refs = attachmentReferences(value, column.type).map(item => Object.fromEntries(Object.entries(item).map(([key, field]) => {
          // Validate again after redaction: a masked hostname or entire URL must
          // fail before returning a snapshot that cannot survive its own reader.
          if (key === 'url' || key === 'thumb') {
            const canonical = attachmentUrl(field);
            // A persisted snapshot is evidence, not fresh input to sanitize.
            if (!sanitize && canonical !== field) throw Error('Сохранённая ссылка вложения неканонична.');
            return [key, attachmentUrl(cleanAttachment(canonical))];
          }
          if (typeof field !== 'string') return [key, field];
          const cleaned = (key === 'name' ? cleanAttachment : clean)(field);
          return [key, cleaned.trim() ? cleaned : '[REDACTED]'];
        })));
        return [id, refs];
      }
      if (column.type === 'reference') {
        if (Array.isArray(value) === (column.referenceMultiple === true)) {
          try {
            const links = referenceLinks(value).map(link => ({ ...link, label: clean(link.label) }));
            return [id, Array.isArray(value) ? links : links[0]];
          } catch {
            throw Error(`Таблица ${documentId}, ${row.id}: некорректная ссылка в «${column.name}».`);
          }
        }
      } else if (column.type !== 'boolean' && typeof value === 'string') {
        return [id, clean(value)];
      }
      throw Error(`Таблица ${documentId}, ${row.id}: некорректное значение «${column.name}».`);
    }));
    return { id: row.id, data, ...(timestamp(row.createdAt) ? { createdAt: row.createdAt } : {}),
      ...(timestamp(row.updatedAt) ? { updatedAt: row.updatedAt } : {}) };
  });
  // Сохраняем конфигурацию столбцов. Идентификаторы и типы остаются точными.
  const cleanSchema = (value: unknown): unknown => {
    if (typeof value === 'string') return clean(value);
    if (Array.isArray(value)) return value.map(cleanSchema);
    if (object(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanSchema(item)]));
    return value;
  };
  const safeColumns = schema.map(column => ({
    ...cleanSchema(column) as Column, id: column.id, type: column.type,
    ...(typeof column.referenceDisplayColumnId === 'string' ? { referenceDisplayColumnId: column.referenceDisplayColumnId } : {}),
  }));
  return { project: PROJECT, documentId, exportedAt, schema: { columns: safeColumns }, rows: cleanRows };
}

export function parseSnapshot(value: unknown, documentId: DocumentId, secretValues?: readonly string[]): Snapshot {
  if (!object(value) || value.project !== PROJECT || value.documentId !== documentId || !object(value.schema)) {
    throw Error(`Ожидался датированный снимок ${PROJECT}/${documentId}.`);
  }
  return makeSnapshot(documentId, value.schema.columns, value.rows, value.exportedAt, secretValues, secretValues !== undefined);
}

function markdownCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value) || object(value)) value = referenceLinks(value).map(link => `${link.label} (${link.id})`).join(', ');
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\|`*_[\]~!]/g, '\\$&').replace(/\r\n?|\n/g, '<br>');
}

export function snapshotMarkdown(snapshot: Snapshot): string {
  const { schema: { columns }, rows, documentId, project, exportedAt } = snapshot;
  const cells = (values: unknown[]) => `| ${values.map(markdownCell).join(' | ')} |`;
  return [
    `# ${documentId === DOC.input ? 'Ввод ручных tests' : 'web-pc'}`,
    '', `Juxt · ${project}/${documentId} · ${exportedAt}`, '',
    cells(['UUID', ...columns.map(column => column.name)]),
    cells(columns.map(() => '---').concat('---')),
    ...rows.map(row => cells([row.id, ...columns.map(column => column.type === 'documents'
      ? documentLinks(row.data[column.id]).map(doc => `${doc.name} (${doc.documentId})`).join(', ')
      : column.type === 'files' || column.type === 'imageList'
        ? attachmentReferences(row.data[column.id], column.type).map(item => JSON.stringify(item)).join(', ')
        : row.data[column.id])])),
    '',
  ].join('\n');
}
