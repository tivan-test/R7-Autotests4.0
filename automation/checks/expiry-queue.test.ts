import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { beforeRoomDispatch, prepareExpiryReceipt, searchRoom } from '../../tests/web-pc/fixtures/group-links/expiry-state';

test('private expiry queue stages once, uses server time for eligibility and rotates only a cleaned operation',async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(),'r7-expiry-')));
  const path = join(dir,'w19.json');
  const old = { ...process.env };
  Object.assign(process.env,{BASE_URL:'https://stand.invalid',R7_W19_EXPIRY_STATE:path});
  const read = () => JSON.parse(readFileSync(path,'utf8'));
  const deadline = Date.UTC(2031,1,3,4,5);
  let now = deadline - 1, stages = 0, cleanups = 0;
  let found: string | null = 'confirmed-room';
  const staged: string[] = [];
  const ops = {
    async lookup() { return found; },
    async stage() {
      const state = read();
      expect(['reserved','creating']).toContain(state.phase);
      stages++; staged.push(state.phase);
      writeFileSync(path,JSON.stringify({...state,phase:'ready',deadline,url:'https://stand.invalid/invite/example'}));
    },
    async cleanup() {
      const state = read(); expect(state.phase).toBe('cleaning'); cleanups++;
      writeFileSync(path,JSON.stringify({...state,phase:'cleaned',url:undefined}));
    },
    async serverTime() { return now; },
  };
  try {
    expect(existsSync(path)).toBe(false);
    const pending = {readyAfter:'2031-02-03T04:06:00.000Z'};
    expect(await prepareExpiryReceipt(ops)).toEqual(pending);
    const first = read().operationId;
    expect(await prepareExpiryReceipt(ops)).toEqual(pending);
    expect(stages).toBe(1);
    now = deadline + 60_000;
    expect(await prepareExpiryReceipt(ops)).toEqual({});
    expect(read().operationId).toBe(first);
    writeFileSync(path,JSON.stringify({...read(),phase:'cleaning'}));
    expect(await prepareExpiryReceipt(ops)).toEqual({});
    expect(cleanups).toBe(1); expect(stages).toBe(2);
    expect(read().operationId).not.toBe(first);
    const next = read().operationId;
    writeFileSync(path,JSON.stringify({...read(),phase:'creating'}));
    await prepareExpiryReceipt(ops);
    expect(read().operationId).toBe(next); expect(stages).toBe(3);
    expect(staged.at(-1)).toBe('creating');
    found = null;
    for (const createDispatch of [undefined,'possible']) {
      const uncertain = JSON.stringify({...read(),phase:'creating',createDispatch,url:undefined});
      writeFileSync(path,uncertain);
      await expect(prepareExpiryReceipt(ops)).rejects.toThrow();
      expect(readFileSync(path,'utf8')).toBe(uncertain);
      expect(stages).toBe(3);
    }
    writeFileSync(path,JSON.stringify({...read(),phase:'creating',createDispatch:'armed',url:undefined}));
    await prepareExpiryReceipt(ops);
    expect(read().operationId).toBe(next);
    expect(staged.at(-1)).toBe('reserved');
    const unknown = JSON.stringify({...read(),phase:'creating'});
    writeFileSync(path,unknown);
    await expect(prepareExpiryReceipt({...ops,lookup:async () => { throw Error('unconfirmed search'); }})).rejects.toThrow();
    expect(readFileSync(path,'utf8')).toBe(unknown);
    const alien = JSON.stringify({...read(),stand:'https://other.invalid',phase:'cleaned'});
    writeFileSync(path,alien);
    await expect(prepareExpiryReceipt(ops)).rejects.toThrow('стенду');
    expect(readFileSync(path,'utf8')).toBe(alien);
  } finally {
    for (const key of ['BASE_URL','R7_W19_EXPIRY_STATE']) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key]=old[key];
    }
    rmSync(dir,{recursive:true,force:true});
  }
});

test('room absence requires a successful fresh server search for the exact operation',async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({baseURL:'https://fixture.invalid',offline:true});
  const name = 'TEST_W19_fixture';
  let body: unknown = {data:{groups:{list:[]}}}, status = 200;
  try {
    await page.route('**/*',route => {
      const u = new URL(route.request().url());
      if (u.pathname === '/chats') return route.fulfill({contentType:'text/html',body:`<input data-testid="users-search-input"
        oninput="fetch('/api/v2/search?keyword='+this.value+'&amp;history=1&amp;page=1&amp;type=0')">`});
      return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    });
    expect(await searchRoom(page,name)).toBeNull();
    body = {data:{groups:{list:[{name,_id:'room-123'}]}}};
    expect(await searchRoom(page,name)).toBe('room-123');
    body = {data:{groups:{list:[{name:'unrelated',_id:'123'}]}}};
    await expect(searchRoom(page,name)).rejects.toThrow();
    body = {data:{}}; await expect(searchRoom(page,name)).rejects.toThrow();
    status = 500; body = {data:{groups:{list:[]}}};
    await expect(searchRoom(page,name)).rejects.toThrow();
  } finally { await browser.close(); }
}, 45_000);

test('the private dispatch record precedes the unmodified UI create request',async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({baseURL:'https://fixture.invalid',offline:true,serviceWorkers:'block'});
  let marked = false;
  const observed: [boolean,string|null][] = [];
  try {
    await page.route('**/*',async route => {
      if (route.request().method() === 'POST') {
        observed.push([marked,route.request().postData()]);
        return route.fulfill({contentType:'application/json',body:'{}'});
      }
      return route.fulfill({contentType:'text/html',body:'<button>Создать</button>'});
    });
    await page.goto('/chats');
    await beforeRoomDispatch(page, () => { marked = true; });
    expect(marked).toBe(false);
    await page.evaluate(async () => { await fetch('/api/v2/room',{method:'POST',body:'original-form'}); });
    expect(observed).toEqual([[true,'original-form']]);
  } finally { await browser.close(); }
}, 15_000);
