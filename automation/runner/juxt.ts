// Транспорт и обработка страниц перенесены из прежнего клиента Juxt.
const URL_MCP = 'https://juxtaboard.com/api/mcp';
export const PROJECT = 'oVQ5He';
export const DOC = { input: 3288, webPc: 3282 } as const;
export type DocumentId = typeof DOC[keyof typeof DOC];
export type ReadTool = 'datatable_get_schema' | 'datatable_get_rows';
type Args = Record<string, unknown>;
type RpcResponse = { result?: Record<string, unknown>; error?: { code: number; message: string } };
export type Row = { id: string; data: Args; createdAt?: string; updatedAt?: string };
export const isRowId = (id: unknown): id is string => typeof id === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);
export class JuxtError extends Error {}
export class ChangingTable extends JuxtError {}
export class JuxtAccessDenied extends JuxtError {}
class ExpiredJuxtSession extends JuxtError {}

export function juxtToken(source: Record<string, string | undefined> = process.env): string {
  return source.JUXT_TOKEN_CODEX ?? source.JUXT_TOKEN ?? '';
}

export class Juxt {
  private connection?: Promise<string | undefined>;
  private nextId = 1;

  constructor(private readonly token = juxtToken(), private readonly timeoutMs = 60_000) {
    if (!token) throw new JuxtError('JUXT_TOKEN_CODEX не задан (также поддерживается JUXT_TOKEN).');
  }

  private hideCredentials(text: string, ...sessionIds: (string | undefined)[]): string {
    const values = [this.token, ...sessionIds].filter((value): value is string => Boolean(value));
    for (const value of values.sort((a,b) => b.length-a.length)) text = text.replaceAll(value, '***');
    return text;
  }

  private rpcBody(method: string, params: Args, notification = false): string {
    return JSON.stringify(notification
      ? { jsonrpc: '2.0', method, params }
      : { jsonrpc: '2.0', id: this.nextId++, method, params });
  }

  private async post(method: string, body: string, sessionId?: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${this.token}`,
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    const res = await fetch(URL_MCP, { method: 'POST', headers, body, signal: AbortSignal.timeout(this.timeoutMs) });
    const text = await res.text();
    if (sessionId && res.status === 404 && text.trim() === '{"error":"Session not found or expired"}')
      throw new ExpiredJuxtSession(`${method}: HTTP 404, сессия MCP истекла`);
    const receivedSessionId = res.headers.get('mcp-session-id') ?? undefined;
    const hide = (message: string) => this.hideCredentials(message, sessionId, receivedSessionId);
    if (res.status === 401 || res.status === 403) throw new JuxtAccessDenied(`Juxt: HTTP ${res.status}, проверьте токен и права доступа.`);
    if (!res.ok) throw new JuxtError(`${method}: HTTP ${res.status} ${hide(res.statusText)}`);
    let response: RpcResponse | undefined;
    try { response = parseBody(res.headers.get('content-type') ?? '', text); }
    catch { throw new JuxtError(`${method}: некорректный ответ MCP`); }
    if (response?.error) throw new JuxtError(`${method}: JSON-RPC ${response.error.code}`);
    return {response, receivedSessionId};
  }

  private async openSession(): Promise<string | undefined> {
    const {receivedSessionId} = await this.post('initialize', this.rpcBody('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'r7-autotests', version: '1.0' },
    }));
    await this.post('notifications/initialized', this.rpcBody('notifications/initialized', {}, true), receivedSessionId);
    return receivedSessionId;
  }

  private startConnection(): Promise<string | undefined> {
    const connection = this.openSession();
    this.connection = connection;
    void connection.catch(() => {
      if (this.connection === connection) this.connection = undefined;
    });
    return connection;
  }

  private async rpc(
    method: 'tools/call', params: Args, session?: { sent?: string; received?: string },
  ): Promise<RpcResponse | undefined> {
    const connection = this.connection;
    const body = this.rpcBody(method, params);
    const send = async (sessionId?: string) => {
      const {response, receivedSessionId} = await this.post(method, body, sessionId);
      if (session) Object.assign(session, {sent:sessionId, received:receivedSessionId});
      return response;
    };
    const sessionId = await connection;
    try { return await send(sessionId); }
    catch (error) {
      if (!(error instanceof ExpiredJuxtSession)) throw error;
      // Другой запрос мог уже начать подключение для этого отказавшего сеанса.
      const replacement = this.connection === connection ? this.startConnection() : this.connection;
      if (!replacement) throw error;
      return send(await replacement);
    }
  }

  async connect(): Promise<void> {
    await (this.connection ?? this.startConnection());
  }

  async call<T>(tool: ReadTool, args: Args): Promise<T> {
    if ((tool !== 'datatable_get_schema' && tool !== 'datatable_get_rows') ||
        (args.documentId !== DOC.input && args.documentId !== DOC.webPc)) {
      throw new JuxtError('Экспорт разрешает только чтение схемы и строк 3288 и 3282.');
    }
    return this.requestTool<T>(tool, args);
  }

  protected async requestTool<T>(tool: string, args: Args): Promise<T> {
    await this.connect();
    const res = await this.rpc('tools/call', { name: tool, arguments: args });
    if (!res?.result || !Array.isArray(res.result.content) || res.result.isError) {
      throw new JuxtError(`Таблица ${args.documentId}: ${tool} не подтверждён (offset=${args.offset ?? 0}).`);
    }
    let parsed: T & { rejected?: unknown; failed?: unknown };
    try {
      const content = res.result.content as { text?: string }[];
      parsed = JSON.parse(content.map(c => c.text ?? '').join('\n'));
    } catch {
      throw new JuxtError(`Таблица ${args.documentId}: ${tool} вернул некорректный JSON.`);
    }
    if (!parsed || (Array.isArray(parsed.rejected) ? parsed.rejected.length : parsed.rejected) || (Array.isArray(parsed.failed) ? parsed.failed.length : parsed.failed)) throw new JuxtError(`Таблица ${args.documentId}: ошибка ${tool}.`);
    return parsed;
  }

  async rows(documentId: DocumentId, columns: string[]): Promise<Row[]> {
    const all: Row[] = [];
    const seen = new Set<string>();
    const limit = 100;
    let promisedPage = false;
    let total: number | undefined;
    for (let offset = 0; ;) {
      const page = await this.call<{
        rows: Row[]; hasMore?: boolean; total?: number; totalCount?: number; offset?: number; limit?: number; documentId?: number;
      }>('datatable_get_rows', { documentId, offset, limit, columns: JSON.stringify(columns) });
      if (!Array.isArray(page.rows) || page.rows.length > limit ||
          (page.hasMore !== undefined && typeof page.hasMore !== 'boolean') ||
          (page.offset !== undefined && page.offset !== offset) ||
          (page.limit !== undefined && page.limit !== limit) ||
          (page.documentId !== undefined && page.documentId !== documentId)) {
        throw new JuxtError(`Таблица ${documentId}: некорректная страница offset=${offset}.`);
      }
      if ((promisedPage || page.hasMore) && !page.rows.length) {
        throw new ChangingTable(`Таблица ${documentId}: ожидаемая страница offset=${offset} исчезла.`);
      }
      const count = page.total ?? page.totalCount;
      if (count !== undefined) {
        if (!Number.isInteger(count) || count < 0) throw new JuxtError(`Таблица ${documentId}: некорректный счётчик.`);
        if (total !== undefined && count !== total) throw new ChangingTable(`Таблица ${documentId}: изменился счётчик строк.`);
        total = count;
      }
      for (const row of page.rows) {
        if (!isRowId(row?.id)) throw new JuxtError(`Таблица ${documentId}: некорректный UUID строки на offset=${offset}.`);
        const identity = row.id.toLowerCase();
        if (seen.has(identity)) throw new ChangingTable(`Таблица ${documentId}: повтор UUID строки на offset=${offset}.`);
        seen.add(identity);
        all.push(row);
      }
      const more = page.hasMore ?? (total === undefined ? page.rows.length === limit : all.length < total);
      if (total !== undefined && (all.length > total || (more ? all.length >= total : all.length !== total))) {
        throw new ChangingTable(`Таблица ${documentId}: страницы не сходятся с общим счётчиком.`);
      }
      if (!more) return all;
      if (!page.rows.length) throw new ChangingTable(`Таблица ${documentId}: ожидаемая страница offset=${offset} пуста.`);
      promisedPage = page.hasMore === true || (total !== undefined && all.length < total);
      offset += page.rows.length;
    }
  }
}

function parseBody(contentType: string, text: string): RpcResponse | undefined {
  if (!text.trim()) return undefined;
  if (contentType.includes('text/event-stream')) {
    const data = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean);
    return data.length ? (JSON.parse(data[data.length - 1]) as RpcResponse) : undefined;
  }
  return JSON.parse(text) as RpcResponse;
}
