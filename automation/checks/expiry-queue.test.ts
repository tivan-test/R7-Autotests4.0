import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { beforeRoomDispatch, dispatchHistoricalMessage, prepareExpiryReceipt, searchRoom } from '../../tests/web-pc/fixtures/group-links/expiry-state';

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
      writeFileSync(path,JSON.stringify({...state,phase:'ready',deadline,url:'https://stand.invalid/invite/example',
        history: { text: 'TEST_История_'+state.operationId, confirmedAt:deadline-1 }}));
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

test('a legacy ready link gets historical proof before expiry without changing its operation, address or deadline', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt, marker }) => {
    let stages = 0;
    const now = receipt.deadline - 30_000;
    const ops = {
      async lookup() { throw Error('Existing ready operation must not recreate a group'); },
      async cleanup() { throw Error('Existing ready operation must not delete its group'); },
      async stage() {
        stages++;
        const state = JSON.parse(readFileSync(path,'utf8'));
        expect(state).toEqual(receipt);
        writeFileSync(path,JSON.stringify({...state, history: { text: marker, confirmedAt: now }}));
      },
      async serverTime() { return now; },
    };
    const pending = {readyAfter:'2031-02-03T04:06:00.000Z'};
    expect(await prepareExpiryReceipt(ops)).toEqual(pending);
    expect(stages).toBe(1);
    expect(await prepareExpiryReceipt(ops)).toEqual(pending);
    expect(stages).toBe(1);
    expect(JSON.parse(readFileSync(path,'utf8'))).toEqual({...receipt, history: { text: marker, confirmedAt: now }});
  });
});

test('an expired legacy link is cleaned before a fresh operation is staged with its own deadline', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt }) => {
    const now = receipt.deadline;
    const newDeadline = now + 120 * 60_000;
    let cleanups = 0, stages = 0;
    const read = () => JSON.parse(readFileSync(path,'utf8'));
    const ops = {
      async lookup() { throw Error('Unexpected lookup'); },
      async cleanup() {
        cleanups++;
        expect(read()).toEqual(receipt);
        writeFileSync(path,JSON.stringify({...receipt, phase:'cleaned', url:undefined}));
      },
      async stage() {
        stages++;
        expect(cleanups).toBe(1);
        const fresh = read();
        expect(fresh.phase).toBe('reserved');
        expect(fresh.operationId).not.toBe(receipt.operationId);
        expect(fresh.url).toBeUndefined();
        expect(fresh.deadline).toBeUndefined();
        writeFileSync(path,JSON.stringify({...fresh, phase:'ready', url:'https://stand.invalid/invite/fresh',
          deadline:newDeadline, history:{text:'TEST_История_'+fresh.operationId,confirmedAt:now}}));
      },
      async serverTime() { return now; },
    };
    expect(await prepareExpiryReceipt(ops)).toEqual({readyAfter:'2031-02-03T06:06:00.000Z'});
    expect(await prepareExpiryReceipt(ops)).toEqual({readyAfter:'2031-02-03T06:06:00.000Z'});
    expect([cleanups,stages]).toEqual([1,1]);
  });
});

test('failed or unconfirmed cleanup never replaces an expired legacy operation', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt }) => {
    let stages = 0;
    const ops = {
      async lookup() { throw Error('Unexpected lookup'); },
      async stage() { stages++; },
      async serverTime() { return receipt.deadline + 120_000; },
    };
    await expect(prepareExpiryReceipt({...ops, async cleanup() { throw Error('Ownership verification failed'); }}))
      .rejects.toThrow('Ownership verification failed');
    expect(JSON.parse(readFileSync(path,'utf8'))).toEqual(receipt);
    const cleaning = {...receipt,phase:'cleaning'};
    await expect(prepareExpiryReceipt({...ops, async cleanup() {
      writeFileSync(path,JSON.stringify(cleaning));
    }})).rejects.toThrow(/завершение очистки/u);
    expect(JSON.parse(readFileSync(path,'utf8'))).toEqual(cleaning);
    expect(stages).toBe(0);
  });
});

test('historical proof must have the receipt operation marker and a pre-expiry confirmation', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt, marker }) => {
    const ops = {
      async lookup() { throw Error('Unexpected lookup'); },
      async cleanup() { throw Error('Unexpected cleanup'); },
      async stage() { throw Error('Unexpected stage'); },
      async serverTime() { return receipt.deadline + 60_000; },
    };
    for (const history of [
      { text: 'TEST_История_99999999-aaaa-4bbb-8ccc-123456789abc', confirmedAt:receipt.deadline-1 },
      { text:marker, confirmedAt:receipt.deadline },
    ]) {
      writeFileSync(path,JSON.stringify({...receipt,history}));
      await expect(prepareExpiryReceipt(ops)).rejects.toThrow(/контрольн/u);
    }
  });
});

test('a staging callback that leaves historical proof absent cannot make the resource eligible', async () => {
  await withLegacyReadyReceipt(async ({ receipt }) => {
    await expect(prepareExpiryReceipt({
      async lookup() { throw Error('Unexpected lookup'); },
      async cleanup() { throw Error('Unexpected cleanup'); },
      async stage() {},
      async serverTime() { return receipt.deadline - 30_000; },
    })).rejects.toThrow(/контрольн/u);
  });
});

async function withLegacyReadyReceipt(body: (f: {
  path: string; receipt: {deadline: number; operationId: string}; marker: string;
}) => Promise<void>) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(),'r7-expiry-')));
  const path = join(dir,'w19.json');
  const old = { BASE_URL: process.env.BASE_URL, R7_W19_EXPIRY_STATE: process.env.R7_W19_EXPIRY_STATE };
  Object.assign(process.env,{BASE_URL:'https://stand.invalid',R7_W19_EXPIRY_STATE:path});
  const operationId = '12345678-abcd-4111-8222-123456789abc';
  const receipt = {
    sourceUuid:'64612c63-6e2f-4b10-8223-67c952e117df', operationId, name:'TEST_W19_'+operationId,
    phase:'ready', stand:'https://stand.invalid', url:'https://stand.invalid/invite/example',
    deadline:Date.UTC(2031,1,3,4,5), roomId:'confirmed-room',
  };
  try {
    writeFileSync(path,JSON.stringify(receipt),{mode:0o600});
    await body({path,receipt,marker:'TEST_История_'+operationId});
  } finally {
    for (const key of ['BASE_URL','R7_W19_EXPIRY_STATE'] as const) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key]=old[key];
    }
    rmSync(dir,{recursive:true,force:true});
  }
}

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


const testMarker = 'TEST_История_пример';

test.each([
  ['ready keyboard', false],
  ['keyboard that becomes editable after loading', true],
] as const)('historical message is dispatched through the %s', (_case, pending) => withHistoricalComposer(pending, async page => {
  await dispatchHistoricalMessage(page, testMarker, () => 2000);
  expect(await page.getByTestId('messages-list').innerText()).toBe(testMarker);
}), 15_000);

test('an expired dispatch window prevents Enter after the keyboard becomes editable', () => withHistoricalComposer(true, async page => {
  await expect(dispatchHistoricalMessage(page, testMarker, () => {
    throw Error('Срок ссылки истёк');
  })).rejects.toThrow('Срок ссылки истёк');
  expect(await page.getByTestId('chat-keyboard-input').innerText()).toBe(testMarker);
  expect(await page.getByTestId('messages-list').getByTestId('message-bubble-wrapper').count()).toBe(0);
}), 15_000);

async function withHistoricalComposer(pending: boolean, body: (page: Page) => Promise<void>) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<main data-testid="chat-main">
      <div data-testid="chat-keyboard-input" contenteditable="${!pending}" aria-disabled="${pending}" tabindex="${pending ? -1 : 0}" style="min-height:20px"></div>
      <section data-testid="messages-list"></section></main>
      <script>
        document.querySelector('[data-testid="chat-keyboard-input"]').addEventListener('keydown', event => {
          if (!event.isTrusted || event.key !== 'Enter' || !event.target.isContentEditable ||
              event.target.getAttribute('aria-disabled') !== 'false') return;
          const row = document.createElement('article');
          row.dataset.testid = 'message-bubble-wrapper';
          const payload = document.createElement('div');
          payload.dataset.testid = 'message-text';
          payload.textContent = event.target.textContent;
          row.append(payload);
          document.querySelector('[data-testid="messages-list"]').append(row);
          event.preventDefault();
        });
      </script>`);
    if (pending) {
      await page.getByTestId('chat-keyboard-input').evaluate(editor => {
        setTimeout(() => {
          editor.setAttribute('contenteditable','true');
          editor.setAttribute('aria-disabled','false');
          editor.setAttribute('tabindex','0');
        }, 1000);
      });
    }
    await body(page);
  } finally { await browser.close(); }
}
