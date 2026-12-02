import { expect, spyOn, test } from 'bun:test';
import { chromium, webkit, type BrowserContext } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountStatePath, prepareAccounts, readPreparedState, savePreparedState } from '../runner/accounts';
import { ensureSessionLifetime } from '../runner/session-lifetime';

test('state is bound to browser and account, stand and login', async () => {
  expect(accountStatePath(1, 'webkit')).toMatch(/private\/auth\/webkit\/1\.json$/);
  expect(accountStatePath(1, 'chrome')).not.toBe(accountStatePath(1, 'webkit'));
  expect(accountStatePath(2, 'webkit')).not.toBe(accountStatePath(1, 'webkit'));

  const dir = mkdtempSync(join(tmpdir(), 'r7-bound-state-'));
  const browser = await chromium.launch();
  const path = join(dir, 'bound.json');
  const baseURL = 'https://stand.invalid';
  const source = { R7_USER1_LOGIN: 'fixture-first', R7_USER2_LOGIN: 'fixture-first', R7_USER1_PASSWORD: 'fixture-secret' };
  const options = { path, baseURL, source };
  const cookie = {
    name: 'team-at', value: 'fixture-session', domain: 'stand.invalid', path: '/', secure: true,
    httpOnly: true, sameSite: 'Lax' as const, expires: Date.now() / 1000 + 900,
  };
  const state: Awaited<ReturnType<BrowserContext['storageState']>> = { cookies: [cookie], origins: [] };
  try {
    await savePreparedState({ storageState: async () => state }, 1, 'webkit', undefined, options);
    expect(readPreparedState(1, 'webkit', options)).toEqual(state);
    expect(readPreparedState(1, 'chrome', options)).toBeNull();
    expect(readPreparedState(2, 'webkit', options)).toBeNull();
    expect(readPreparedState(1, 'webkit', { ...options, baseURL: 'https://other.invalid' })).toBeNull();
    expect(readPreparedState(1, 'webkit', { ...options, source: { ...source, R7_USER1_LOGIN: 'other' } })).toBeNull();
    const { r7Binding } = JSON.parse(readFileSync(path, 'utf8'));
    expect(typeof r7Binding).toBe('string');
    expect(r7Binding).not.toMatch(/fixture-first|fixture-secret|fixture-session/);
    // The real pinned Playwright loader accepts the bound file through its normal path API.
    const context = await browser.newContext({ storageState: path });
    try { expect(await context.cookies()).toMatchObject([cookie]); }
    finally { await context.close(); }
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('renewal uses selected browser', async () => {
  const saved = process.env.R7_NO_DOTENV;
  const webkitLaunch = spyOn(webkit, 'launch').mockRejectedValue(new Error('selected launch fixture'));
  const chromiumLaunch = spyOn(chromium, 'launch').mockRejectedValue(new Error('unexpected Chromium'));
  const signal = new AbortController().signal;
  try {
    delete process.env.R7_NO_DOTENV;
    await expect(ensureSessionLifetime('https://stand.invalid', {
      read: () => ({ cookies: [{ name: 'team-at', domain: 'stand.invalid', path: '/', expires: 1 }] }),
      renew: () => prepareAccounts([2], 'webkit', signal),
    })).rejects.toThrow('selected launch fixture');
    expect(webkitLaunch).toHaveBeenCalledTimes(1);
    expect(chromiumLaunch).not.toHaveBeenCalled();
  } finally {
    webkitLaunch.mockRestore();
    chromiumLaunch.mockRestore();
    if (saved === undefined) delete process.env.R7_NO_DOTENV; else process.env.R7_NO_DOTENV = saved;
  }
});
