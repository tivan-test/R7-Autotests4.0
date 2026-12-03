import { expect, test } from 'bun:test';
import { AsyncLocalStorage, AsyncResource } from 'node:async_hooks';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page, type Request, type Route } from '@playwright/test';
import { engineProjects, normalizeEngineTargets } from '../runner/engine-targets';
import { browserIdForProject } from '../runner/selection';
import {
  beforeRoomDelete, beforeRoomDispatch, completeExpiryCleanup, dispatchHistoricalMessage, prepareExpiryReceipt,
  receiptPath, receiptPathForBrowser, searchRoom, withReceiptLock,
} from '../../tests/web-pc/fixtures/group-links/expiry-state';

test('expiry DELETE blocks a replacement room and a foreign origin before dispatch', async () => {
  const stand = 'https://stand.invalid';
  const roomId = 'original-room';
  for (const url of [stand + '/api/v2/room/replacement-room', 'https://other.invalid/api/v2/room/' + roomId]) {
    let phase = 'ready';
    const request = syntheticRoomRequests();
    const { blocked, arm } = await beforeRoomDelete(request.page, stand, roomId, () => { phase = 'cleaning'; });
    arm();
    await request.dispatch('DELETE', url);
    expect(await blocked).toHaveProperty('message', 'Не подтверждён исходный идентификатор своей группы.');
    expect(request.events).toEqual(['abort:blockedbyclient']);
    expect(phase).toBe('ready');
    await request.dispatch('DELETE', stand + '/api/v2/room/' + roomId);
    expect(request.events).toEqual(['abort:blockedbyclient', 'abort:blockedbyclient']);
    expect(phase).toBe('ready');
  }
});

test('expiry DELETE dispatch follows confirmation and saving the cleaning receipt', async () => {
  const stand = 'https://stand.invalid';
  const roomId = 'room/id';
  const url = stand + '/api/v2/room/room%2Fid';
  const premature = syntheticRoomRequests();
  const unarmed = await beforeRoomDelete(premature.page, stand, roomId, () => premature.events.push('save:cleaning'));
  await premature.dispatch('DELETE', url);
  expect(await unarmed.blocked).toBeInstanceOf(Error);
  expect(premature.events).toEqual(['abort:blockedbyclient']);

  const valid = syntheticRoomRequests();
  const { arm, matches } = await beforeRoomDelete(valid.page, stand, roomId, () => valid.events.push('save:cleaning'));
  await valid.dispatch('GET', url);
  expect(matches(url)).toBe(true);
  arm();
  await valid.dispatch('DELETE', url);
  expect(valid.events).toEqual(['dispatch:GET', 'save:cleaning', 'dispatch:DELETE']);

  const writeFailed = syntheticRoomRequests();
  const failed = await beforeRoomDelete(writeFailed.page, stand, roomId, () => { throw Error('write failed'); });
  failed.arm();
  await writeFailed.dispatch('DELETE', url);
  expect(await failed.blocked).toHaveProperty('message', 'Не удалось сохранить квитанцию перед удалением своей группы.');
  expect(writeFailed.events).toEqual(['abort:blockedbyclient']);
});

test.each([
  ['POST', 'firefox', 'possible'],
  ['DELETE', 'webkit', 'cleaning'],
] as const)('expiry %s records in the registered engine scope from an external event', async (method, browserId, nextPhase) => {
  const scope = new AsyncLocalStorage<string>();
  const transport = new AsyncResource('synthetic Playwright transport');
  const base = join(tmpdir(), 'w19.json');
  const path = receiptPathForBrowser(base, browserId);
  const saved = new Map([[base, 'chromium receipt'], [path, 'engine receipt']]);
  const stand = 'https://stand.invalid';
  const roomId = 'original-room';
  const request = syntheticRoomRequests(transport);
  const record = () => {
    const activePath = scope.getStore() ?? base;
    saved.set(activePath, nextPhase);
    request.events.push('save:' + activePath);
  };
  try {
    await scope.run(path, async () => {
      if (method === 'POST') await beforeRoomDispatch(request.page, record);
      else (await beforeRoomDelete(request.page, stand, roomId, record)).arm();
    });
    const endpoint = stand + '/api/v2/room';
    await scope.run(base, async () => {
      await request.dispatch(method, method === 'POST' ? endpoint : endpoint + '/' + roomId);
      expect(scope.getStore()).toBe(base);
    });
    expect(transport.runInAsyncScope(() => scope.getStore())).toBeUndefined();
    expect(request.events).toEqual(['save:' + path, 'dispatch:' + method]);
    expect(saved.get(base)).toBe('chromium receipt');
    expect(saved.get(path)).toBe(nextPhase);
  } finally { transport.emitDestroy(); }
});

function syntheticRoomRequests(transport?: AsyncResource) {
  const events: string[] = [];
  let handler!: Parameters<Page['route']>[1];
  let matches: ((url: URL) => boolean) | undefined;
  const page: Pick<Page, 'route' | 'url'> = {
    url: () => 'https://stand.invalid/chats',
    async route(url, callback) {
      matches = typeof url === 'function' ? url : undefined;
      if (!matches) expect(url).toBe('**/*');
      handler = callback;
      const dispose = async () => {};
      return { dispose, [Symbol.asyncDispose]: dispose };
    },
  };
  return {
    page, events,
    async dispatch(method: 'GET' | 'POST' | 'DELETE', url: string) {
      if (matches) expect(matches(new URL(url))).toBe(true);
      const request = { method: () => method, url: () => url } as Request;
      const route = {
        request: () => request,
        async abort(reason: string) { events.push('abort:' + reason); },
        async fallback() { events.push('dispatch:' + method); },
      } as Route;
      if (transport) await transport.runInAsyncScope(handler, undefined, route, request);
      else await handler(route, request);
    },
  };
}

test('expiry receipt paths share the legacy base only within Chromium', () => {
  const dir = join(tmpdir(), 'r7-expiry-custom');
  const base = join(dir, 'lease.state.json');
  expect(receiptPathForBrowser(base)).toBe(base);
  for (const profile of ['chromium', 'chrome', 'edge', 'yandex'] as const) {
    expect(receiptPathForBrowser(base, profile)).toBe(base);
  }
  expect(receiptPathForBrowser(base, 'firefox')).toBe(join(dir, 'lease.state.firefox.json'));
  expect(receiptPathForBrowser(base, 'webkit')).toBe(join(dir, 'lease.state.webkit.json'));
  expect(receiptPathForBrowser(join(dir, 'lease'), 'webkit')).toBe(join(dir, 'lease.webkit'));
});

test.skipIf(process.platform !== 'linux')('each engine stages, consumes and cleans its own expiry receipt', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt }) => {
    // The existing operation already belongs to the base path. Preparation
    // must finish that operation in Chromium without copying it to siblings.
    const deadline = receipt.deadline;
    let now = deadline - 1;
    const pending = { readyAfter: new Date(deadline + 60_000).toISOString() };
    const projects = engineProjects(normalizeEngineTargets('all'));
    expect(projects).toEqual(['chromium', 'firefox', 'webkit']);
    const snapshots = new Map<string, string>();
    const write = (value: string) => writeFileSync(receiptPath(), value, { mode: 0o600 });
    const read = () => readFileSync(receiptPath(), 'utf8');
    let staged = 0;
    const ops = {
      async lookup(name: string) {
        const state = JSON.parse(read());
        expect(state.name).toBe(name);
        return state.roomId;
      },
      async stage() {
        const state = JSON.parse(read());
        expect(['reserved', 'ready']).toContain(state.phase);
        staged++;
        write(JSON.stringify({ ...state, phase: 'ready', deadline,
          url: state.url ?? 'https://stand.invalid/invite/' + state.operationId,
          roomId: state.roomId ?? 'room-' + state.operationId,
          history: { text: 'TEST_История_' + state.operationId, confirmedAt: now } }));
      },
      async cleanup() {
        const state = JSON.parse(read());
        expect(state.phase).toBe('cleaning');
        write(JSON.stringify({ ...state, phase: 'cleaned', url: undefined }));
      },
      async serverTime() { return now; },
    };

    await withReceiptLock(async () => {
      expect(receiptPath()).toBe(path);
      expect(await prepareExpiryReceipt(ops)).toEqual(pending);
    });
    const legacy = read();
    for (const project of projects) {
      await withReceiptLock(async () => {
        const expected = receiptPathForBrowser(path, project);
        expect(receiptPath()).toBe(expected);
        expect(existsSync(expected + '.lock')).toBe(true);
        expect(await prepareExpiryReceipt(ops)).toEqual(pending);
        snapshots.set(project, read());
      }, project);
    }
    expect(staged).toBe(3);
    expect(snapshots.get('chromium')).toBe(legacy);
    const operationIds = new Set([...snapshots.values()].map(value => JSON.parse(value).operationId));
    expect(operationIds.size).toBe(3);
    expect(JSON.parse(legacy).operationId).toBe(receipt.operationId);

    now = deadline + 59_999;
    await withReceiptLock(async () => expect(await prepareExpiryReceipt(ops)).toEqual(pending), 'firefox');
    now++;
    for (const [index, project] of projects.entries()) {
      // Preparation and the worker resolve the same path under their own lock.
      await withReceiptLock(async () => expect(await prepareExpiryReceipt(ops)).toEqual({}), project);
      await withReceiptLock(async () => {
        expect(read()).toBe(snapshots.get(project)!);
        write(JSON.stringify({ ...JSON.parse(read()), phase: 'cleaning' }));
        await ops.cleanup();
        expect(JSON.parse(read())).toMatchObject({
          operationId: JSON.parse(snapshots.get(project)!).operationId, phase: 'cleaned',
        });
      }, browserIdForProject(project));
      for (const later of projects.slice(index + 1)) {
        await withReceiptLock(async () => {
          expect(read()).toBe(snapshots.get(later)!);
          expect(await prepareExpiryReceipt(ops)).toEqual({});
        }, later);
      }
    }
    expect(staged).toBe(3);
  });
});

test.skipIf(process.platform !== 'linux')('expiry lock scopes are asynchronous and contend only for the same engine', async () => {
  await withLegacyReadyReceipt(async ({ path }) => {
    const firefox = receiptPathForBrowser(path, 'firefox');
    const webkit = receiptPathForBrowser(path, 'webkit');
    await withReceiptLock(async () => {
      const peerActive = Promise.withResolvers<void>();
      const firstChecked = Promise.withResolvers<void>();
      await Promise.all([
        (async () => {
          await peerActive.promise;
          try { expect(receiptPath()).toBe(firefox); } finally { firstChecked.resolve(); }
        })(),
        withReceiptLock(async () => {
          peerActive.resolve();
          await firstChecked.promise;
          expect(receiptPath()).toBe(webkit);
        }, 'webkit').catch(error => { peerActive.resolve(); throw error; }),
      ]);
      expect(receiptPath()).toBe(firefox);
      expect(existsSync(firefox + '.lock')).toBe(true);
      expect(existsSync(webkit + '.lock')).toBe(true);
      await expect(withReceiptLock(async () => { throw Error('Body should not run'); }, 'firefox'))
        .rejects.toThrow('Квитанция уже используется');
      await withReceiptLock(async () => expect(receiptPath()).toBe(path));
      expect(receiptPath()).toBe(firefox);
    }, 'firefox');
    expect(receiptPath()).toBe(path);
    await withReceiptLock(async () => expect(receiptPath()).toBe(firefox), 'firefox');
  });
});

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
      found = 'confirmed-room';
      writeFileSync(path,JSON.stringify({...state,phase:'ready',deadline,roomId:found,url:'https://stand.invalid/invite/example',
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
        writeFileSync(path,JSON.stringify({...fresh, phase:'ready', roomId:'fresh-room', url:'https://stand.invalid/invite/fresh',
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

test.skipIf(process.platform !== 'linux')('legacy receipts without an original group ID stay unchanged', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt, marker }) => {
    let operations = 0;
    const ops = {
      async lookup() { operations++; return 'replacement-room'; },
      async stage() { operations++; },
      async cleanup() { operations++; },
      async serverTime() { return receipt.deadline + 60_000; },
    };
    for (const [phase, history] of [
      ['ready', { text: marker, confirmedAt: receipt.deadline - 1 }],
      ['ready', undefined],
      ['cleaning', undefined],
    ] as const) {
      const saved = JSON.stringify({ ...receipt, roomId: undefined, phase, history });
      writeFileSync(path, saved);
      await expect(prepareExpiryReceipt(ops)).rejects.toThrow(/исходный идентификатор группы/u);
      expect(readFileSync(path, 'utf8')).toBe(saved);
    }
    expect(operations).toBe(0);
  });
});

test.skipIf(process.platform !== 'linux')('an elapsed receipt requires the same original group ID before execution', async () => {
  await withLegacyReadyReceipt(async ({ path, receipt, marker }) => {
    const saved = JSON.stringify({ ...receipt, history: { text: marker, confirmedAt: receipt.deadline - 1 } });
    writeFileSync(path, saved);
    for (const found of [null, 'replacement-room', 'confirmed-room']) {
      const preparation = prepareExpiryReceipt({
        async lookup() { return found; },
        async stage() { throw Error('Unexpected stage'); },
        async cleanup() { throw Error('Unexpected cleanup'); },
        async serverTime() { return receipt.deadline + 60_000; },
      });
      if (found === 'confirmed-room') expect(await preparation).toEqual({});
      else await expect(preparation).rejects.toThrow(/исходный идентификатор своей группы/u);
      expect(readFileSync(path, 'utf8')).toBe(saved);
    }
  });
});

test.skipIf(process.platform !== 'linux')('external expiry POST records only the locked Firefox receipt', async () => {
  const transport = new AsyncResource('synthetic Playwright transport');
  try {
    await withLegacyReadyReceipt(async ({ path: base, receipt }) => {
      const chromiumBefore = readFileSync(base, 'utf8');
      await withReceiptLock(async () => {
        const path = receiptPath();
        expect(path).toBe(receiptPathForBrowser(base, 'firefox'));
        const operationId = '22345678-abcd-4111-8222-123456789abc';
        const creating = {
          ...receipt, operationId, name: 'TEST_W19_' + operationId, phase: 'creating', createDispatch: 'armed',
        };
        writeFileSync(path, JSON.stringify(creating), { mode: 0o600 });
        const request = syntheticRoomRequests(transport);
        const possible = { ...creating, createDispatch: 'possible' };
        await beforeRoomDispatch(request.page, () => {
          writeFileSync(receiptPath(), JSON.stringify(possible), { mode: 0o600 });
          request.events.push('save:possible');
        });
        await request.dispatch('POST', 'https://stand.invalid/api/v2/room');
        expect(request.events).toEqual(['save:possible', 'dispatch:POST']);
        expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(possible);
      }, 'firefox');
      expect(readFileSync(base, 'utf8')).toBe(chromiumBefore);
    });
  } finally { transport.emitDestroy(); }
});

test.skipIf(process.platform !== 'linux')('expiry cleanup recovery waits for P3 after the original DELETE', async () => {
  await withLegacyReadyReceipt(async ({ path: base, receipt: legacy }) => {
    const transport = new AsyncResource('synthetic Playwright transport');
    const chromiumBefore = readFileSync(base, 'utf8');
    const path = receiptPathForBrowser(base, 'webkit');
    const operationId = '32345678-abcd-4111-8222-123456789abc';
    const originalRoom = 'webkit-room';
    const receipt = { ...legacy, operationId, name: 'TEST_W19_' + operationId, roomId: originalRoom };
    const marker = 'TEST_История_' + operationId;
    const read = () => readFileSync(path, 'utf8');
    const ready = JSON.stringify({ ...receipt, history: { text: marker, confirmedAt: receipt.deadline - 1 } });
    writeFileSync(path, ready, { mode: 0o600 });
    let ownerRoom: string | null = originalRoom;
    let selectedByUi = 'replacement-room';
    let thirdSearch: 'unknown' | 'present' | 'absent' = 'unknown';
    let deletions = 0, stages = 0, thirdChecks = 0;
    let finishedCleanup: string | undefined;
    const cleanupOps = {
      async searchOwner() { return ownerRoom; },
      async searchPeer() { return null; },
      async searchThird() {
        thirdChecks++;
        if (thirdSearch === 'unknown') throw Error('P3 search unavailable');
        return thirdSearch === 'present' ? originalRoom : null;
      },
      async remove(roomId: string, record: () => void) {
        const { page, events, dispatch } = syntheticRoomRequests(transport);
        const stand = 'https://stand.invalid';
        const { blocked, arm } = await beforeRoomDelete(page, stand, roomId, record);
        arm();
        await dispatch('DELETE', stand + '/api/v2/room/' + selectedByUi);
        if (events.includes('abort:blockedbyclient')) throw await blocked;
        expect(events).toEqual(['dispatch:DELETE']);
        expect(JSON.parse(read())).toMatchObject({ phase: 'cleaning', operationId: receipt.operationId, roomId });
        deletions++;
        ownerRoom = null;
      },
    };
    const cleanup = async () => {
      await completeExpiryCleanup(JSON.parse(read()), cleanupOps);
      finishedCleanup = read();
    };

    await expect(withReceiptLock(cleanup, 'webkit')).rejects.toThrow(/исходный идентификатор своей группы/u);
    expect(read()).toBe(ready);
    expect([deletions, thirdChecks]).toEqual([0, 0]);

    selectedByUi = originalRoom;
    await expect(withReceiptLock(cleanup, 'webkit')).rejects.toThrow('P3 search unavailable');
    const cleaning = read();
    expect(JSON.parse(cleaning)).toEqual({ ...JSON.parse(ready), phase: 'cleaning' });
    expect(readFileSync(base, 'utf8')).toBe(chromiumBefore);
    expect([deletions, thirdChecks]).toEqual([1, 1]);

    const now = receipt.deadline + 60_000;
    const nextDeadline = now + 120 * 60_000;
    const prepareOps = {
      async lookup() { throw Error('The pending fresh receipt needs no eligibility lookup'); },
      cleanup,
      async stage() {
        stages++;
        const fresh = JSON.parse(read());
        expect(fresh).toMatchObject({ phase: 'reserved' });
        expect(fresh.operationId).not.toBe(receipt.operationId);
        writeFileSync(path, JSON.stringify({ ...fresh, phase: 'ready', roomId: 'fresh-room',
          url: 'https://stand.invalid/invite/fresh', deadline: nextDeadline,
          history: { text: 'TEST_История_' + fresh.operationId, confirmedAt: now } }));
      },
      async serverTime() { return now; },
    };

    const prepare = () => withReceiptLock(() => prepareExpiryReceipt(prepareOps), 'webkit');
    await expect(prepare()).rejects.toThrow('P3 search unavailable');
    expect(read()).toBe(cleaning);
    expect([deletions, stages, thirdChecks]).toEqual([1, 0, 2]);

    thirdSearch = 'present';
    await expect(prepare()).rejects.toThrow(/по-прежнему найдена/u);
    expect(read()).toBe(cleaning);
    expect([deletions, stages, thirdChecks]).toEqual([1, 0, 3]);

    thirdSearch = 'absent';
    expect(await prepare()).toEqual({ readyAfter: new Date(nextDeadline + 60_000).toISOString() });
    expect(finishedCleanup).toBeDefined();
    expect(JSON.parse(finishedCleanup!)).toEqual({ ...JSON.parse(cleaning), phase: 'cleaned', url: undefined });
    expect([deletions, stages, thirdChecks]).toEqual([1, 1, 4]);
    expect(readFileSync(base, 'utf8')).toBe(chromiumBefore);
    transport.emitDestroy();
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
