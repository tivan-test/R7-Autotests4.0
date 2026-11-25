// Доверенная подготовка сессий. Модуль не читает env-файлы; participant не выполняет вход и не получает пароли.
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sm0000 } from './sm0000';
export type AccountNumber = 1 | 2 | 3;
export function accountStatePath(account: AccountNumber): string {
  if (![1, 2, 3].includes(account)) throw new Error('Допустимы только аккаунты 1, 2, 3');
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../private/auth', `user${account}.json`);
}
const stand = (source: Record<string, string | undefined> = process.env) => { const url = source.BASE_URL ?? ''; sm0000(url); return url.replace(/\/$/, ''); };
// Аватар рисуется из localStorage до проверки токена сервером. Готовность подтверждает
// завершённый защищённый запрос списка контактов, а не закэшированная шапка.
export function contactsSessionReady(page: Page): Promise<boolean> {
  const loaded = page.waitForResponse(r => new URL(r.url()).origin === new URL(page.url()).origin
    && new URL(r.url()).pathname === '/api/v2/user/list/1'
    && r.request().method() === 'GET' && r.status() === 200, { timeout: 60_000 }).then(async r => {
    if (await r.finished()) throw new Error('Не завершилась загрузка контактов');
    const { expect } = await import('@playwright/test');
    await expect(page).toHaveURL(/\/contacts(?:[/?#]|$)/);
    await expect(page.getByTestId('header-profile-avatar')).toBeVisible();
    return true;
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
  accountStatePath(account);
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
  await loginWithUI({
    open: async () => { await page.goto(stand()); },
    form: async () => {
      for (const name of ['Организация', 'Логин', 'Пароль']) await expect(page.getByPlaceholder(name, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Войти через Корп. Сервер', exact: true })).toBeVisible();
    },
    corporate: async () => {
      const opened = page.waitForEvent('popup');
      await page.getByRole('button', { name: 'Войти через Корп. Сервер', exact: true }).click();
      popup = await opened;
      await expect(popup.getByPlaceholder('Логин или email', { exact: true })).toBeVisible();
      const host = process.env.CORP_LOGIN_HOST;
      if (!host || new URL(popup.url()).hostname !== host) throw new Error('Окно входа не соответствует CORP_LOGIN_HOST');
    },
    login: async value => { await popup.getByPlaceholder('Логин или email', { exact: true }).fill(value); },
    password: async value => { await popup.getByPlaceholder('Пароль', { exact: true }).fill(value); },
    submit: async () => {
      const closed = popup.waitForEvent('close');
      await popup.getByRole('button', { name: 'Войти', exact: true }).click();
      await closed;
      await expect(avatar).toBeVisible({ timeout: 60_000 });
    },
    contacts: async () => {
      const [ready] = await Promise.all([contactsSessionReady(page), page.getByTestId('sidebar-contacts-link').click()]);
      if (!ready) throw new Error('После входа не подтверждена сессия аккаунта');
    },
  }, account, process.env, step);
}
type SessionIO = { valid(account: AccountNumber): Promise<boolean>; login(account: AccountNumber): Promise<void> };
type PreparationOptions = { freshLogin?: boolean; signal?: AbortSignal };

export async function savePreparedState(context: Pick<BrowserContext,'storageState'>, path: string, signal?: AbortSignal) {
  const state = await context.storageState();
  const { writeAtomic } = await import('./run-result');
  signal?.throwIfAborted();
  writeAtomic(path,JSON.stringify(state));
}

export async function prepareAccounts(accounts: readonly AccountNumber[], injected?: SessionIO, options: PreparationOptions = {}): Promise<void> {
  const requested = [...new Set(accounts)];
  requested.forEach(accountStatePath);
  if (!requested.length) return;
  async function prepare(io: SessionIO) {
    for (const n of requested) {
      options.signal?.throwIfAborted();
      if (options.freshLogin || !(await io.valid(n))) await io.login(n);
    }
  }
  if (injected) return prepare(injected);
  if (process.env.R7_NO_DOTENV === '1') throw new Error('Сессия требует доверенной подготовки; агент не выполняет вход');
  options.signal?.throwIfAborted();
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ headless: true });
  const interrupt = () => { void browser.close().catch(() => {}); };
  options.signal?.addEventListener('abort',interrupt,{ once:true });
  try {
    options.signal?.throwIfAborted();
    await prepare({
      async valid(n) {
        const state = accountStatePath(n);
        if (!existsSync(state)) return false;
        const c = await browser.newContext({ storageState: state, baseURL: stand(), locale: 'ru-RU' });
        try {
          const valid = await openPreparedSession(await c.newPage());
          if (valid) await savePreparedState(c,state,options.signal);
          return valid;
        } finally { await c.close(); }
      },
      async login(n) {
        const c = await browser.newContext({ baseURL: stand(), locale: 'ru-RU' });
        try {
          await loginAccount(await c.newPage(), n);
          await savePreparedState(c,accountStatePath(n),options.signal);
        } finally { await c.close(); }
      },
    });
  } finally {
    options.signal?.removeEventListener('abort',interrupt);
    await browser.close();
  }
}
export async function participant(browser: Browser, account: AccountNumber, options: { statePath?: string; baseURL?: string } = {}): Promise<BrowserContext> {
  const path = options.statePath ?? accountStatePath(account);
  if (!existsSync(path)) throw new Error(`Аккаунт ${account}: требуется доверенная подготовка сессии`);
  const c = await browser.newContext({ storageState: path, baseURL: options.baseURL ?? stand(), locale: 'ru-RU' });
  try {
    const p = await c.newPage();
    if (!(await openPreparedSession(p))) throw new Error(`Аккаунт ${account}: истёкшая сессия, нужна доверенная подготовка`);
    await p.close(); return c;
  } catch (error) { await c.close(); throw error; }
}
