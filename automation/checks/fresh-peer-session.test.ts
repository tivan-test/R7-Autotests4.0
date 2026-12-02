import { expect, spyOn, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareAccounts, readPreparedState, savePreparedState } from '../runner/accounts';

test('regular preparation reuses valid sessions and fresh preparation signs in both additional roles once', async () => {
  const calls: string[] = [];
  const io = {
    async valid(n: number) { calls.push('probe-' + n); return n !== 3; },
    async login(n: number) { calls.push('login-' + n); },
  };
  const signal = new AbortController().signal;
  await prepareAccounts([1,2,3], 'chromium', signal, { injected: io });
  expect(calls.splice(0)).toEqual(['probe-1','probe-2','probe-3','login-3']);
  await prepareAccounts([2,3,2], 'chromium', signal, { injected: io, freshLogin:true });
  expect(calls.splice(0)).toEqual(['login-2','login-3']);
  await prepareAccounts([], 'chromium', signal, { injected: io, freshLogin:true });
  expect(calls).toEqual([]);
});

test('fresh preparation propagates a login error and skips any later account', async () => {
  const calls: number[] = [];
  const signal = new AbortController().signal;
  await expect(prepareAccounts([2,3], 'chromium', signal, { freshLogin: true, injected: {
    async valid() { throw Error('Unexpected cache probe'); },
    async login(n) { calls.push(n); throw Error('UI login failed'); },
  }})).rejects.toThrow('UI login failed');
  expect(calls).toEqual([2]);
});

test('fresh state is replaced atomically only after serialization succeeds, without an interruption', async () => {
  const dir = mkdtempSync(join(tmpdir(),'r7-state-contract-'));
  const state = join(dir,'peer.json');
  const verified = { cookies:[], origins:[] };
  const options = { path: state, baseURL: 'https://stand.invalid', source: { R7_USER2_LOGIN: 'fixture' } };
  try {
    writeFileSync(state,'old-state',{mode:0o600});
    await expect(savePreparedState({ storageState:async () => { throw Error('interrupted write'); } }, 2, 'chromium', undefined, options)).rejects.toThrow();
    expect(readFileSync(state,'utf8')).toBe('old-state');
    const abort = new AbortController();
    await expect(savePreparedState({ storageState:async () => { abort.abort(); return verified; } }, 2, 'chromium', abort.signal, options)).rejects.toThrow();
    expect(readFileSync(state,'utf8')).toBe('old-state');
    await savePreparedState({ storageState:async () => verified }, 2, 'chromium', undefined, options);
    expect(readPreparedState(2, 'chromium', options)).toEqual(verified);
    expect(statSync(state).mode & 0o777).toBe(0o600);
    expect(readdirSync(dir)).toEqual(['peer.json']);
  } finally { rmSync(dir,{ recursive:true,force:true }); }
});


test('abort interrupts a pending UI login before writing either prepared role', async () => {
  const saved = { ...process.env };
  const browser = await chromium.launch();
  const launch = spyOn(chromium,'launch').mockResolvedValue(browser);
  const open = browser.newContext.bind(browser);
  const controller = new AbortController();
  let reached!: () => void;
  const request = new Promise<void>(resolve => { reached = resolve; });
  spyOn(browser,'newContext').mockImplementation(async options => {
    const context = await open({ ...options, offline: true });
    await context.route('**/*', async route => {
      await route.fulfill({ contentType:'text/html',body:'<p>waiting for the login UI</p>' });
      reached();
    });
    return context;
  });
  try {
    Object.assign(process.env,{ BASE_URL:'https://stand.invalid', R7_USER2_LOGIN:'fixture', R7_USER2_PASSWORD:'fixture', R7_USER2_FULL_NAME:'fixture' });
    delete process.env.R7_NO_DOTENV;
    const login = prepareAccounts([2,3], 'chromium', controller.signal, { freshLogin: true });
    const completed = login.then(() => 'resolved',() => 'rejected');
    await Promise.race([request,completed.then(outcome => { throw Error('UI never reached: ' + outcome); })]);
    controller.abort();
    expect(await completed).toBe('rejected');
  } finally {
    controller.abort();
    launch.mockRestore();
    await browser.close();
    for (const key of ['BASE_URL','R7_USER2_LOGIN','R7_USER2_PASSWORD','R7_USER2_FULL_NAME','R7_NO_DOTENV']) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
},10000);

test('corporate POST failure reports only role, stage and endpoint/status and captures the open popup', async () => {
  const dir = mkdtempSync(join(tmpdir(),'r7-login-diagnostic-'));
  const old = { ...process.env };
  const browser = await chromium.launch();
  const launch = spyOn(chromium,'launch').mockResolvedValue(browser);
  const open = browser.newContext.bind(browser);
  try {
    Object.assign(process.env,{BASE_URL:'https://stand.invalid',CORP_LOGIN_HOST:'corp.invalid',
      R7_USER3_LOGIN:'private-login',R7_USER3_PASSWORD:'private-pass',R7_USER3_FULL_NAME:'private-name'});
    delete process.env.R7_NO_DOTENV;
    spyOn(browser,'newContext').mockImplementation(async opts => {
      const c = await open({...opts,offline:true});
      await c.route('**/*', route => {
        const url = new URL(route.request().url());
        const login = '<input placeholder="Логин или email"><input placeholder="Пароль"><button onclick="fetch(\'/api/v2/Auth/login/?token=secret-query\',{method:\'POST\'})">Войти</button>';
        if (url.pathname === '/api/v2/user/list/1') return route.fulfill({status:401,body:'unauthenticated splash'});
        if (url.pathname === '/api/v2/Auth/login/') return route.fulfill({status:500,body:'secret-server-body'});
        const stand = '<script>fetch("/api/v2/user/list/1")</script><input placeholder="Организация"><input placeholder="Логин"><input placeholder="Пароль"><button>Войти</button><button onclick="window.open(\'https://corp.invalid/\')">Войти через Корп. Сервер</button>';
        return route.fulfill({contentType:'text/html; charset=utf-8',body:url.hostname === 'corp.invalid' ? '<div hidden id=box>'+login+'</div><script>setTimeout(()=>box.hidden=false,5200)</script>' : stand});
      });
      return c;
    });
    const error = await prepareAccounts([3], 'chromium', new AbortController().signal, { freshLogin: true, runDir: dir }).then(() => null,e => e);
    expect(error.message).toContain('POST /api/v2/Auth/login/');
    expect(error.message).toContain('HTTP 500');
    expect(error.step).toMatch(/^5\./);
    expect(error.message).not.toMatch(/private-|secret-/);
    expect(readFileSync(join(dir,error.screenshot)).subarray(1,4).toString()).toBe('PNG');
  } finally {
    launch.mockRestore(); await browser.close(); rmSync(dir,{recursive:true,force:true});
    for (const key of ['BASE_URL','CORP_LOGIN_HOST','R7_USER3_LOGIN','R7_USER3_PASSWORD','R7_USER3_FULL_NAME','R7_NO_DOTENV']) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
    }
  }
},10000);
