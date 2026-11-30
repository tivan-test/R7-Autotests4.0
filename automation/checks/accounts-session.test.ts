import { test, expect, mock } from 'bun:test';
import { chromium, expect as webExpect, type Browser, type Route } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contactsSessionReady, openPreparedSession, participant, savePreparedState } from '../runner/accounts';
import { ensureSessionLifetime } from '../runner/session-lifetime';

const baseURL = 'https://stand.invalid';
const shell = `<div data-testid="header-profile-avatar">Cached avatar</div>
<script>fetch('/api/v2/user/list/1').then(r => {
  if (!r.ok) location.href='/login';
  else localStorage.setItem('fixture-session', 'renewed');
});</script>`;
const login = '<button>Войти через Корп. Сервер</button>';

test('cached avatar cannot validate a session while the protected request is pending or rejected', async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL, offline: true });
  try {
    let release!: (route: Route) => void;
    const requested = new Promise<Route>(resolve => { release = resolve; });
    await context.route('**/*', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v2/user/list/1') { release(route); return; }
      await route.fulfill({ contentType: 'text/html; charset=utf-8', body: path === '/login' ? login : shell });
    });
    const page = await context.newPage();
    let finished = false;
    const ready = openPreparedSession(page).then(value => { finished = true; return value; });
    const request = await requested;
    await webExpect(page.getByTestId('header-profile-avatar')).toBeVisible();
    expect(finished).toBe(false);
    await request.fulfill({ status: 401, body: '{}' });
    expect(await ready).toBe(false);
    expect(new URL(page.url()).pathname).toBe('/login');
  } finally { await context.close(); await browser.close(); }
}, 15_000);

test('participant waits for authenticated loading, keeps refreshed state, and returns a usable context', async () => {
  const browser = await chromium.launch();
  const dir = mkdtempSync(join(tmpdir(), 'r7-session-fixture-'));
  const statePath = join(dir, 'artificial.json');
  const oldLogin = process.env.R7_USER1_LOGIN;
  process.env.R7_USER1_LOGIN = 'fixture-actor';
  const state = { cookies: [], origins: [] };
  let closed = false;
  try {
    await savePreparedState({ storageState: async () => state }, 1, 'chromium', undefined, { path: statePath, baseURL });
    const wrapper = { newContext: async (options: object) => {
      const context = await browser.newContext({ ...options, offline: true });
      context.on('close', () => { closed = true; });
      await context.route('**/*', route => route.fulfill(new URL(route.request().url()).pathname === '/api/v2/user/list/1'
        ? { contentType: 'application/json', body: '{}' }
        : { contentType: 'text/html; charset=utf-8', body: shell }));
      return context;
    } } as unknown as Browser;
    const options = {
      browserId: 'chromium' as const, statePath, baseURL,
      serviceWorkers: 'block' as const, storageState: '/unexpected-override.json',
    };
    const context = await participant(wrapper, 1, options);
    expect(closed).toBe(false);
    expect(context.pages()).toHaveLength(0);
    const refreshed = await context.storageState();
    expect(refreshed.origins[0]?.localStorage).toContainEqual({ name: 'fixture-session', value: 'renewed' });
    const page = await context.newPage();
    expect(await openPreparedSession(page)).toBe(true);
    await context.close();
  } finally {
    if (oldLogin === undefined) delete process.env.R7_USER1_LOGIN; else process.env.R7_USER1_LOGIN = oldLogin;
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
}, 15_000);

test('participant closes the context when prepared authentication is rejected', async () => {
  const browser = await chromium.launch();
  const dir = mkdtempSync(join(tmpdir(), 'r7-expired-fixture-'));
  const statePath = join(dir, 'artificial.json');
  const oldLogin = process.env.R7_USER1_LOGIN;
  process.env.R7_USER1_LOGIN = 'fixture-actor';
  const state = { cookies: [], origins: [] };
  let closed = false;
  try {
    await savePreparedState({ storageState: async () => state }, 1, 'chromium', undefined, { path: statePath, baseURL });
    const wrapper = { newContext: async (options: object) => {
      const context = await browser.newContext({ ...options, offline: true });
      context.on('close', () => { closed = true; });
      await context.route('**/*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: login }));
      return context;
    } } as unknown as Browser;
    await expect(participant(wrapper, 1, { browserId: 'chromium', statePath, baseURL })).rejects.toThrow('истёкшая сессия');
    expect(closed).toBe(true);
  } finally {
    if (oldLogin === undefined) delete process.env.R7_USER1_LOGIN; else process.env.R7_USER1_LOGIN = oldLogin;
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
}, 15_000);

test('participant rejects misplaced and legacy state before creating a browser context', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'r7-rejected-binding-'));
  const statePath = join(dir, 'artificial.json');
  const saved = { ...process.env };
  const options = { browserId: 'webkit' as const, statePath, baseURL };
  const newContext = mock(async () => { throw Error('context should not be created'); });
  const browser = { newContext } as unknown as Browser;
  const state = { cookies: [], origins: [] };
  try {
    Object.assign(process.env, { R7_USER1_LOGIN: 'fixture-login', R7_USER2_LOGIN: 'fixture-login' });
    await savePreparedState({ storageState: async () => state }, 1, 'webkit', undefined, { path: statePath, baseURL });
    await expect(participant(browser, 1, { ...options, browserId: 'chrome' })).rejects.toThrow('доверенная подготовка');
    await expect(participant(browser, 2, options)).rejects.toThrow('доверенная подготовка');
    await expect(participant(browser, 1, { ...options, baseURL: 'https://other.invalid' })).rejects.toThrow('доверенная подготовка');
    process.env.R7_USER1_LOGIN = 'another-fixture-login';
    await expect(participant(browser, 1, options)).rejects.toThrow('доверенная подготовка');
    process.env.R7_USER1_LOGIN = 'fixture-login';
    writeFileSync(statePath, JSON.stringify(state));
    await expect(participant(browser, 1, options)).rejects.toThrow('доверенная подготовка');
    expect(newContext).not.toHaveBeenCalled();
  } finally {
    for (const key of ['R7_USER1_LOGIN', 'R7_USER2_LOGIN']) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('contacts response without a ready page causes one bounded session renewal', async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL, offline: true });
  try {
    await context.route('**/*', route => route.fulfill(new URL(route.request().url()).pathname === '/api/v2/user/list/1'
      ? { contentType: 'application/json', body: '{}' }
      : { contentType: 'text/html; charset=utf-8', body: '<script>fetch("/api/v2/user/list/1");</script>' }));
    const page = await context.newPage();
    const renew = mock(async () => {});
    const now = 1_000_000;
    await expect(ensureSessionLifetime(baseURL, {
      read: () => ({
        cookies: [{ name: 'team-at', domain: 'stand.invalid', path: '/', secure: true, expires: now / 1000 + 900 }],
      }),
      now: () => now,
      verify: () => openPreparedSession(page),
      renew,
    })).resolves.toBe(true);
    expect(renew).toHaveBeenCalledTimes(1);
  } finally { await context.close(); await browser.close(); }
}, 15_000);

test('protected contacts and a visible avatar confirm readiness before an unrelated image loads', async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL, offline: true });
  let image: Route | undefined;
  try {
    let pauseImage!: (route: Route) => void;
    const imageRequested = new Promise<Route>(resolve => { pauseImage = resolve; });
    await context.route('**/*', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/decoration.png') {
        pauseImage(route);
        return;
      }
      if (path === '/api/v2/user/list/1') {
        await route.fulfill({ contentType: 'application/json', body: '{}' });
        return;
      }
      await route.fulfill({ contentType: 'text/html; charset=utf-8', body: shell + '<img src="/decoration.png">' });
    });
    const page = await context.newPage();
    const ready = contactsSessionReady(page);
    await page.goto('/contacts', { waitUntil: 'commit' });
    image = await imageRequested;
    expect(await ready).toBe(true);
    expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
  } finally {
    if (image) await image.abort();
    await context.close();
    await browser.close();
  }
}, 15_000);
