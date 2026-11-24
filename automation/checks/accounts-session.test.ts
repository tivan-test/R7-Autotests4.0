import { test, expect } from 'bun:test';
import { chromium, expect as webExpect, type Browser, type Route } from '@playwright/test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openPreparedSession, participant } from '../runner/accounts';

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
  writeFileSync(statePath, JSON.stringify({ cookies: [], origins: [] }));
  let closed = false;
  try {
    const wrapper = { newContext: async (options: object) => {
      const context = await browser.newContext({ ...options, offline: true });
      context.on('close', () => { closed = true; });
      await context.route('**/*', route => route.fulfill(new URL(route.request().url()).pathname === '/api/v2/user/list/1'
        ? { contentType: 'application/json', body: '{}' }
        : { contentType: 'text/html; charset=utf-8', body: shell }));
      return context;
    } } as unknown as Browser;
    const context = await participant(wrapper, 1, { statePath, baseURL });
    expect(closed).toBe(false);
    expect(context.pages()).toHaveLength(0);
    const state = await context.storageState();
    expect(state.origins[0]?.localStorage).toContainEqual({ name: 'fixture-session', value: 'renewed' });
    const page = await context.newPage();
    expect(await openPreparedSession(page)).toBe(true);
    await context.close();
  } finally { await browser.close(); rmSync(dir, { recursive: true, force: true }); }
}, 15_000);

test('participant closes the context when prepared authentication is rejected', async () => {
  const browser = await chromium.launch();
  const dir = mkdtempSync(join(tmpdir(), 'r7-expired-fixture-'));
  const statePath = join(dir, 'artificial.json');
  writeFileSync(statePath, JSON.stringify({ cookies: [], origins: [] }));
  let closed = false;
  try {
    const wrapper = { newContext: async (options: object) => {
      const context = await browser.newContext({ ...options, offline: true });
      context.on('close', () => { closed = true; });
      await context.route('**/*', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: login }));
      return context;
    } } as unknown as Browser;
    await expect(participant(wrapper, 1, { statePath, baseURL })).rejects.toThrow('истёкшая сессия');
    expect(closed).toBe(true);
  } finally { await browser.close(); rmSync(dir, { recursive: true, force: true }); }
}, 15_000);
