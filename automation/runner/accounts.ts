// Доверенная подготовка сессий. Модуль не читает env-файлы; participant не выполняет вход и не получает пароли.
import type { Browser, BrowserContext, Page, Request, Response } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserProfile, requireYandexExecutable, type BrowserId } from './browsers';
import { baseUrl } from './env';
import { PreparationError } from './preparation';
import { sm0000 } from './sm0000';
export type AccountNumber = 1 | 2 | 3;
function assertAccount(account: AccountNumber): void {
  if (![1, 2, 3].includes(account)) throw new Error('Допустимы только аккаунты 1, 2, 3');
}
export function accountStatePath(account: AccountNumber, browserId: BrowserId): string {
  assertAccount(account);
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../private/auth', browserId, `${account}.json`);
}
const stand = (source: Record<string, string | undefined> = process.env) => { const url = source.BASE_URL ?? ''; sm0000(url); return url.replace(/\/$/, ''); };
// Аватар рисуется из localStorage до проверки токена сервером. Готовность подтверждает
// завершённый защищённый запрос списка контактов, а не закэшированная шапка.
export function contactsSessionReady(page: Page): Promise<boolean> {
  const loaded = page.waitForResponse(r => new URL(r.url()).origin === new URL(page.url()).origin
    && new URL(r.url()).pathname === '/api/v2/user/list/1'
    && r.request().method() === 'GET' && r.status() === 200, { timeout: 60_000 }).then(async r => {
    if (await r.finished()) throw new Error('Не завершилась загрузка контактов');
    try {
      await page.waitForURL(/\/contacts(?:[/?#]|$)/, { waitUntil: 'commit', timeout: 5000 });
      await page.getByTestId('header-profile-avatar').waitFor({ state: 'visible', timeout: 5000 });
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') return false;
      throw error;
    }
  });
  const loggedOut = page.getByRole('button', { name: 'Войти через Корп. Сервер', exact: true })
    .waitFor({ state: 'visible', timeout: 60_000 }).then(() => false);
  return Promise.race([loaded, loggedOut]);
}
export async function openPreparedSession(page: Page): Promise<boolean> {
  const [ready] = await Promise.all([contactsSessionReady(page), page.goto('/contacts')]);
  return ready;
}
export type LoginUI = {
  open(): Promise<void>; form(): Promise<void>; corporate(): Promise<void>;
  login(value: string): Promise<void>; password(value: string): Promise<void>; submit(): Promise<void>; contacts(): Promise<void>;
};
export type Step = (title: string, body: () => Promise<void>) => Promise<unknown>;
export async function loginWithUI(ui: LoginUI, account: AccountNumber, source: Record<string, string | undefined> = process.env, step: Step = async (_title, body) => body()): Promise<void> {
  assertAccount(account);
  const values = ['LOGIN', 'PASSWORD', 'FULL_NAME'].map(k => source[`R7_USER${account}_${k}`]);
  if (values.some(v => !v)) throw new Error(`Не заданы R7_USER${account}_LOGIN / _PASSWORD / _FULL_NAME`);
  const titles = sm0000(stand(source)).steps.map(s => s.replace('аккаунта 1', `аккаунта ${account}`));
  const actions = [async () => { await ui.open(); await ui.form(); }, () => ui.corporate(), () => ui.login(values[0]!), () => ui.password(values[1]!), () => ui.submit(), () => ui.contacts()];
  for (const [i, action] of actions.entries()) await step(titles[i], action);
}
export async function loginAccount(page: Page, account: AccountNumber, step?: Step): Promise<void> {
  const { expect } = await import('@playwright/test');
  let popup: Page;
  const avatar = page.getByTestId('header-profile-avatar');
  const runStep: Step = async (title, action) => {
    const observed = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let failed!: (error: PreparationError) => void;
      const failure = new Promise<never>((_, reject) => { failed = reject; });
      const observedPage = title.startsWith('5.') ? popup : page;
      const requests = new WeakSet<Request>();
      let contactError: PreparationError | undefined;
      const onRequest = (request: Request) => {
        const url = new URL(request.url());
        const method = request.method();
        if (title.startsWith('5.') && url.hostname === process.env.CORP_LOGIN_HOST && /^\/api\/v2\/auth\/login\/?$/i.test(url.pathname) && method === 'POST') requests.add(request);
        if (title.startsWith('6.') && url.origin === new URL(stand()).origin && url.pathname === '/api/v2/user/list/1' && method === 'GET') requests.add(request);
      };
      const onResponse = (response: Response) => {
        const request = response.request();
        if (!requests.has(request) || response.status() < 400) return;
        const error = new PreparationError(title, `П${account} · ${request.method()} ${new URL(response.url()).pathname} · HTTP ${response.status()}`);
        if (request.method() === 'POST') failed(error);
        else contactError = error; // A later successful refresh still validates the session.
      };
      observedPage.on('request', onRequest);
      observedPage.on('response', onResponse);
      try {
        timer = setTimeout(() => failed(new PreparationError(title, `П${account} · истекло время ожидания шага входа.`)), 30_000);
        await Promise.race([action(), failure]);
      } catch (error) {
        if (contactError) throw contactError;
        if (error instanceof PreparationError) throw error;
        const kind = error instanceof Error && error.name === 'TimeoutError' ? 'истекло время ожидания' : 'шаг входа не завершён';
        throw new PreparationError(title, `П${account} · ${kind}.`);
      } finally {
        clearTimeout(timer);
        observedPage.off('request', onRequest);
        observedPage.off('response', onResponse);
      }
    };
    return step ? step(title, observed) : observed();
  };
  await loginWithUI({
    open: async () => { await page.goto(stand()); },
    form: async () => {
      for (const name of ['Организация', 'Логин', 'Пароль']) await expect(page.getByPlaceholder(name, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Войти через Корп. Сервер', exact: true })).toBeVisible();
    },
    corporate: async () => {
      [popup] = await Promise.all([page.waitForEvent('popup', {timeout:30_000}),
        page.getByRole('button', { name: 'Войти через Корп. Сервер', exact: true }).click()]);
      await expect(popup.getByPlaceholder('Логин или email', { exact: true })).toBeVisible({timeout:30_000});
      const host = process.env.CORP_LOGIN_HOST;
      if (!host || new URL(popup.url()).hostname !== host) throw new Error('Окно входа не соответствует CORP_LOGIN_HOST');
    },
    login: async value => { await popup.getByPlaceholder('Логин или email', { exact: true }).fill(value); },
    password: async value => { await popup.getByPlaceholder('Пароль', { exact: true }).fill(value); },
    submit: async () => {
      await Promise.all([popup.waitForEvent('close', {timeout:30_000}),
        popup.getByRole('button', { name: 'Войти', exact: true }).click()]);
      await expect(avatar).toBeVisible({ timeout: 60_000 });
    },
    contacts: async () => {
      const [ready] = await Promise.all([contactsSessionReady(page), page.getByTestId('sidebar-contacts-link').click()]);
      if (!ready) throw new Error('После входа не подтверждена сессия аккаунта');
    },
  }, account, process.env, runStep);
}
type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;
type StateOptions = { path?: string; baseURL?: string; source?: Readonly<Record<string, string | undefined>> };
type SessionIO = { valid(account: AccountNumber): Promise<boolean>; login(account: AccountNumber): Promise<void> };
type PreparationOptions = { freshLogin?: boolean; runDir?: string; injected?: SessionIO; yandexExecutable?: string };

function stateBinding(account: AccountNumber, browserId: BrowserId, options: StateOptions) {
  assertAccount(account);
  const source = options.source ?? process.env;
  const login = source[`R7_USER${account}_LOGIN`];
  if (!login?.trim()) return null;
  const origin = baseUrl(options.baseURL ?? source.BASE_URL);
  return createHash('sha256').update(JSON.stringify([1, browserId, account, origin, login])).digest('hex');
}

export function readPreparedState(account: AccountNumber, browserId: BrowserId, options: StateOptions = {}): StorageState | null {
  const binding = stateBinding(account, browserId, options);
  if (!binding) return null;
  try {
    const { r7Binding, ...state } = JSON.parse(readFileSync(options.path ?? accountStatePath(account, browserId), 'utf8'));
    if (r7Binding === binding && Array.isArray(state.cookies) && Array.isArray(state.origins)) return state;
  } catch { /* Unreadable or legacy state requires fresh preparation. */ }
  return null;
}

export async function savePreparedState(context: Pick<BrowserContext, 'storageState'>, account: AccountNumber,
  browserId: BrowserId, signal?: AbortSignal, options: StateOptions = {}) {
  const binding = stateBinding(account, browserId, options);
  if (!binding) throw new Error(`Не задан R7_USER${account}_LOGIN.`);
  const state = await context.storageState();
  const { writeAtomic } = await import('./run-result');
  signal?.throwIfAborted();
  const path = options.path ?? accountStatePath(account, browserId);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeAtomic(path, JSON.stringify({ ...state, r7Binding: binding }));
}

export async function withAccountBrowser<T>(browserId: BrowserId, signal: AbortSignal,
  operation: (browser: Browser) => Promise<T>, yandexExecutable?: string): Promise<T> {
  signal.throwIfAborted();
  const { engine, channel, executablePath } = browserProfile(browserId, {
    R7_YANDEX_EXECUTABLE: browserId === 'yandex' ? requireYandexExecutable(yandexExecutable) : undefined,
  });
  const playwright = await import('@playwright/test');
  // Runner owns interruption and must save completed attempts before exiting.
  // Playwright's default SIGINT handler exits the parent process after closing browsers.
  const browser = await playwright[engine].launch({
    headless: true, channel, executablePath, handleSIGINT: false, handleSIGTERM: false,
  });
  const interrupt = () => { void browser.close().catch(() => {}); };
  signal.addEventListener('abort', interrupt, { once: true });
  try {
    signal.throwIfAborted();
    return await operation(browser);
  } finally {
    signal.removeEventListener('abort', interrupt);
    await browser.close();
  }
}

async function probePreparedSession(browser: Browser, account: AccountNumber, browserId: BrowserId, signal: AbortSignal): Promise<boolean> {
  const baseURL = stand();
  const storageState = readPreparedState(account, browserId, { baseURL });
  if (!storageState) return false;
  const context = await browser.newContext({ storageState, baseURL, locale: 'ru-RU', serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    const ready = await openPreparedSession(page).catch(error => {
      signal.throwIfAborted();
      if (error instanceof Error && error.name === 'TimeoutError') return false;
      throw error;
    });
    signal.throwIfAborted();
    if (ready) await savePreparedState(context, account, browserId, signal, { baseURL });
    return ready;
  } finally { await context.close(); }
}

export async function verifyPreparedAccount(account: AccountNumber, browserId: BrowserId, signal: AbortSignal,
  yandexExecutable?: string): Promise<boolean> {
  if (process.env.R7_NO_DOTENV === '1') throw new Error('Сессия требует доверенной подготовки; агент не выполняет вход');
  return withAccountBrowser(browserId, signal, browser => probePreparedSession(browser, account, browserId, signal), yandexExecutable);
}

export async function prepareAccounts(accounts: readonly AccountNumber[], browserId: BrowserId, signal: AbortSignal,
  options: PreparationOptions = {}): Promise<void> {
  const requested = [...new Set(accounts)];
  requested.forEach(assertAccount);
  if (!requested.length) return;

  async function prepare(io: SessionIO) {
    for (const account of requested) {
      signal.throwIfAborted();
      if (options.freshLogin || !(await io.valid(account))) {
        signal.throwIfAborted();
        await io.login(account);
      }
    }
  }

  if (options.injected) return prepare(options.injected);
  if (process.env.R7_NO_DOTENV === '1') throw new Error('Сессия требует доверенной подготовки; агент не выполняет вход');
  await withAccountBrowser(browserId, signal, browser => prepare({
    valid: account => probePreparedSession(browser, account, browserId, signal),
    async login(account) {
      const baseURL = stand();
      const context = await browser.newContext({ baseURL, locale: 'ru-RU' });
      try {
        await loginAccount(await context.newPage(), account);
        await savePreparedState(context, account, browserId, signal, { baseURL });
      } catch (error) {
        const visible = context.pages().at(-1);
        if (!options.runDir || !visible || signal.aborted) throw error;
        const shot = `attachments/preparation-${browserId}-${account}.png`;
        let captured = false;
        try {
          mkdirSync(resolve(options.runDir, 'attachments'), { recursive: true, mode: 0o700 });
          await visible.screenshot({
            path: resolve(options.runDir, shot), timeout: 3000,
            mask: [visible.locator('input, textarea, [contenteditable], pre, [data-testid="header-profile-avatar"]'),
              ...['LOGIN', 'PASSWORD', 'FULL_NAME'].flatMap(field => {
                const value = process.env[`R7_USER${account}_${field}`];
                return value ? [visible.getByText(value, { exact: false })] : [];
              })],
          });
          captured = true;
        } catch { /* The page may already have closed. Preserve the original diagnosis. */ }
        throw new PreparationError(error instanceof PreparationError ? error.step : 'Сохранение сессии',
          error instanceof PreparationError ? error.message : 'Не удалось подготовить свежую сессию.', captured ? shot : undefined);
      } finally { await context.close(); }
    },
  }), options.yandexExecutable);
}

export async function participant(browser: Browser, account: AccountNumber,
  options: { browserId: BrowserId; statePath?: string; baseURL?: string; serviceWorkers?: 'block' }): Promise<BrowserContext> {
  const baseURL = baseUrl(options.baseURL ?? stand());
  const storageState = readPreparedState(account, options.browserId, { path: options.statePath, baseURL });
  if (!storageState) throw new Error(`Аккаунт ${account}: требуется доверенная подготовка сессии`);
  const context = await browser.newContext({ storageState, baseURL, locale: 'ru-RU', serviceWorkers: options.serviceWorkers });
  try {
    const page = await context.newPage();
    if (!(await openPreparedSession(page))) throw new Error(`Аккаунт ${account}: истёкшая сессия, нужна доверенная подготовка`);
    await page.close();
    return context;
  } catch (error) { await context.close(); throw error; }
}
