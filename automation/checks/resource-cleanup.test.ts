import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import type { Page, TestInfo } from '@playwright/test';
import type { PeerChat } from '../../tests/web-pc/fixtures/chat';
import { CLEANUP_FAILURE, withTestCleanup } from '../runner/test-cleanup';

// Bun's module mocks are process-wide. Load the fixture and its doubles only in the child.
function isolatedTest(name: string, run: () => Promise<void>) {
  test(name, async () => {
    if (process.env.R7_RESOURCE_CLEANUP_CHILD === name) return run();
    const child = Bun.spawnSync([
      process.execPath, '--no-env-file', 'test', import.meta.path, '--test-name-pattern', '^' + name + '$',
    ], { env: { PATH: process.env.PATH, R7_NO_DOTENV: '1', R7_RESOURCE_CLEANUP_CHILD: name } });
    expect(child.exitCode, child.stderr.toString() + child.stdout.toString()).toBe(0);
    expect(child.stderr.toString()).toMatch(/\b1 pass\b/);
  });
}

function diagnostics() {
  const attachments: { message: string; only: boolean }[] = [];
  const testInfo = {
    outputPath: (file: string) => file,
    async attach(name: string, options: { body?: string }) {
      if (name === CLEANUP_FAILURE) attachments.push(JSON.parse(options.body!));
    },
  } as unknown as TestInfo;
  const screenshot = async () => Buffer.alloc(0);
  return { attachments, testInfo, screenshot };
}

// Supply the browser's observed values to Playwright's own matcher implementations.
function locatorState(read: (expression: string, attribute?: string) => string | number | boolean) {
  return {
    _apiName: 'Locator',
    async _expect(expression: string, options: {
      expressionArg?: string; expectedNumber?: number;
      expectedText?: { string?: string; regexSource?: string; regexFlags?: string }[];
    }) {
      const received = read(expression, options.expressionArg);
      const text = options.expectedText?.[0];
      const matches = text?.regexSource ? new RegExp(text.regexSource, text.regexFlags).test(String(received)) :
        received === (text?.string ?? options.expectedNumber ?? true);
      return { matches, received: { value: received }, log: [] };
    },
  };
}

function activeChat() {
  return {
    ...locatorState((expression, attribute) => {
      expect([expression, attribute]).toEqual(['to.have.attribute.value', 'data-state']);
      return 'active';
    }),
    getAttribute: async () => 'active',
  };
}

isolatedTest('sheet draft captures only its outgoing echo during the first fill', async () => {
  const playwright = await import('@playwright/test');
  mock.module('@playwright/test', () => ({ ...playwright, expect: playwright.expect.configure({ timeout: 50 }) }));
  const before = ['prior'];
  mock.module('../../tests/web-pc/fixtures/shared-files/loaded-history', () => ({ loadedHistory: async () => before }));
  const { observeDraftMessages } = await import('../../tests/web-pc/fixtures/shared-files/draft-messages');
  const { withSheetDraft } = await import('../../tests/web-pc/fixtures/shared-files/sheet-draft');

  for (const renderedText of ['TEST_Черновик', 'Чужой текст']) {
    const { attachments, testInfo, screenshot } = diagnostics();
    const socket = new EventEmitter();
    const pageEvents = new EventEmitter();
    const actions: string[] = [];
    const primary = Error('fill failed after send');
    let input = '', deleted = false;
    const row = {
      ...locatorState((expression, attribute) => {
        if (expression === 'to.have.class') return 'outgoing__';
        if (expression === 'to.have.count') return deleted ? 0 : 1;
        expect([expression, attribute]).toEqual(['to.have.attribute.value', 'data-option']);
        return 'text';
      }),
      getByTestId(id: string) {
        if (id === 'message-bubble') return { click: async () => { actions.push('open own menu'); } };
        expect(id).toBe('message-text');
        return {
          ...locatorState(() => true),
          async evaluateAll() {
            actions.push('read visible caption');
            return [renderedText];
          },
        };
      },
    };
    const modal = {
      filter: () => modal, isVisible: async () => false,
      getByText: () => locatorState(() => true),
      getByRole(role: string) {
        if (role === 'checkbox') return { ...locatorState(() => true), isChecked: async () => true };
        expect(role).toBe('button');
        return { async click() { deleted = true; actions.push('delete own'); } };
      },
    };
    const menu = {
      filter: () => menu, isVisible: async () => false,
      getByText: () => ({ click: async () => {} }),
    };
    const page = {
      on: pageEvents.on.bind(pageEvents), screenshot,
      evaluate: async () => 'room',
      locator: (selector: string) => selector,
      getByTestId: (id: string) => id === 'modal' ? modal : menu,
    } as unknown as Page;
    const chat = {
      page, chat: activeChat(),
      history: { getByTestId: () => ({ and: (selector: string) => {
        expect(selector).toBe('#own-server');
        return row;
      } }) },
      input: {
        innerText: async () => input,
        async fill(value: string) {
          input = value;
          if (!value) {
            actions.push('clear draft');
            return;
          }
          const send = { roomID: 'room', localID: 'local', userID: 'author', type: 1 };
          const frame = (direction: 'framesent' | 'framereceived', data: object) =>
            socket.emit(direction, { payload: '42' + JSON.stringify([direction === 'framesent' ? 'sendMessage' : 'newmessage', data]) });
          frame('framesent', send);
          frame('framereceived', { ...send, _id: 'own-server' });
          frame('framereceived', { ...send, roomID: 'other-room', _id: 'other-server' });
          frame('framereceived', { ...send, localID: 'unbound', _id: 'incoming-server' });
          throw primary;
        },
      },
    } as unknown as PeerChat;
    const observer = observeDraftMessages(page);
    pageEvents.emit('websocket', socket);

    await expect(withSheetDraft(chat, testInfo, observer, async () => {
      throw Error('Body ran after failed fill');
    }).catch(error => error)).resolves.toBe(primary);
    expect(observer.signals()).toEqual([{ localID: 'local', serverId: 'own-server' }]);
    expect(actions.slice(0, 2)).toEqual(['clear draft', 'read visible caption']);
    if (renderedText === 'TEST_Черновик') {
      expect(actions).toEqual(['clear draft', 'read visible caption', 'open own menu', 'delete own']);
      expect(attachments).toEqual([]);
    } else {
      expect(deleted).toBe(false);
      expect(attachments).toEqual([{ only: false, message: expect.stringContaining('own-server') }]);
    }
  }
});

isolatedTest('sticker cleanup continues after panel and PANDA failures', async () => {
  let selected: string;
  let phase: 'selection' | 'cleanup';
  let failVisibility: boolean;
  let order: string[];
  let released: string[];
  const stickersTab = { click: async () => {} };
  const panelError = Error('panel failed');
  const pandaError = Error('PANDA deletion failed');
  const primary = Error('PANDA send failed after confirmation');
  const chat = { input: { async click() {
    if (phase === 'cleanup') {
      order.push('close panel');
      throw panelError;
    }
  } } };
  mock.module('../../tests/web-pc/fixtures/chat', () => ({ withTestCleanup, openPeerChat: async () => chat }));
  mock.module('../../tests/web-pc/fixtures/message-composer/sticker-picker', () => ({
    stickerPicker: () => ({
      root: {
        ...locatorState(expression => expression === 'to.be.hidden'),
        async isVisible() {
          if (failVisibility) {
            order.push('check panel');
            throw panelError;
          }
          return true;
        },
        async evaluate(_read: unknown, argument: number | string | string[]) {
          if (typeof argument === 'number') return true;
          if (typeof argument === 'string') {
            selected = argument;
            return { src: selected, others: ['other'], x: 1, y: 1 };
          }
          return argument;
        },
      },
      openSmiles: async () => {},
      stickers: stickersTab,
    }),
  }));
  mock.module('../../tests/web-pc/fixtures/chat-map/confirmed-message', () => ({
    observeOwnSends: () => {},
    confirmedMessage: () => {
      const name = selected;
      let confirmed = false;
      return {
        async send(action: () => Promise<void>) {
          await action();
          confirmed = true;
          if (name === 'PANDA' && failVisibility) throw primary;
        },
        identify: async () => locatorState(() => 'sticker'),
        async cleanup() {
          expect(confirmed).toBe(true);
          order.push(name);
          if (name === 'PANDA') throw pandaError;
        },
      };
    },
  }));
  mock.module('../../tests/web-pc/fixtures/personal-messages/revisions/ced2697c23d8abcc/sent-sticker', () => ({
    stickerImage: async () => {},
  }));
  // Drawing validation has native-browser controls; this contract isolates cleanup failures.
  mock.module('../../tests/web-pc/fixtures/personal-messages/sticker-drawing', () => ({
    prepareStickerDrawing: async (_root: unknown, neutral: unknown, name: string, src: string, neighbors: boolean) => {
      expect(neutral).toBe(stickersTab);
      expect([name, src, neighbors]).toEqual([selected, selected, false]);
      return { key: name, point: async () => ({ x: 1, y: 1 }), dispose: async () => { released.push(name); } };
    },
  }));
  const { withOrderedStickers } = await import('../../tests/web-pc/fixtures/personal-messages/ordered-sticker-selection');

  for (failVisibility of [true, false]) {
    const { attachments, testInfo, screenshot } = diagnostics();
    phase = 'selection';
    order = [];
    released = [];
    const page = { screenshot, mouse: { click: async () => {} } } as unknown as Page;
    const thrown = await withOrderedStickers(page, testInfo, async fixture => {
      try {
        await (await fixture.select('MONSTER')).press();
        await (await fixture.select('PANDA')).press();
      } finally { phase = 'cleanup'; }
    }).catch(error => error);

    expect(order).toEqual([failVisibility ? 'check panel' : 'close panel', 'PANDA', 'MONSTER']);
    expect(released).toEqual(['MONSTER', 'PANDA']);
    if (failVisibility) expect(thrown).toBe(primary);
    else {
      expect(thrown).toBeInstanceOf(AggregateError);
      expect((thrown as AggregateError).errors).toEqual([panelError, pandaError]);
    }
    expect(attachments).toEqual([{ only: !failVisibility, message: expect.stringMatching(
      /Закрыть панель стикеров: .*panel failed.*Удалить стикер PANDA: .*PANDA deletion failed/,
    ) }]);
  }
});

async function checkWordCleanup(mode: 'delayed' | 'pending' | 'partial' | 'single' | 'receipt failure' | 'intent failure') {
  const { attachments, testInfo, screenshot } = diagnostics();
  const requests = new EventEmitter();
  const frame = {};
  const firstConfirmed = Promise.withResolvers<void>();
  const cleanupEntered = Promise.withResolvers<void>();
  const secondBody = Promise.withResolvers<object>();
  const primary = Error('Create button failed after first POST');
  const intentError = Error('initial intent write failed');
  const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const document = { id: 'created-id', name: 'Фактическое имя.docx' };
  const removed: { id: string; filename: string; mime: string }[] = [];
  const receipts: { name: string; state: string; id?: string }[] = [];
  let previewPresent = false;
  const disk = {
    getByRole: () => disk, ...locatorState(() => true),
    close: async () => {},
  };
  const page = {
    screenshot, waitForEvent: async () => disk,
    on: requests.on.bind(requests), off: requests.off.bind(requests),
    mainFrame: () => frame, evaluate: async () => 'room',
  } as unknown as Page;
  const chat = { page, chat: activeChat(), chatUrl: 'https://chat.example.test/chats/roomId/room' };
  const preview = {
    ...locatorState(expression => expression === 'to.have.count' ? Number(previewPresent) : previewPresent),
    count: async () => Number(previewPresent),
    locator: () => preview,
    innerText: async () => document.name,
    getByRole: () => ({ click: async () => { previewPresent = false; } }),
  };
  const field = locatorState(() => '');
  const dialog = {
    isVisible: async () => {
      expect(requests.listenerCount('request')).toBe(0);
      cleanupEntered.resolve();
      return false;
    },
    getByRole: () => ({ click: async () => {
      previewPresent = true;
      function emit(body: Promise<object>, name: string) {
        requests.emit('request', {
          url: () => 'https://chat.example.test/api/document/create', method: () => 'POST', frame: () => frame,
          postDataJSON: () => ({ type: 'TEXT_DOCUMENT', chatId: 'room', name }),
          response: async () => ({ ok: () => true, json: () => body }),
        });
      }
      emit(Promise.resolve({ data: document }), '');
      if (mode === 'single' || mode === 'receipt failure' || mode === 'intent failure') return;
      emit(secondBody.promise, 'Второй запрос');
      await firstConfirmed.promise;
      throw primary;
    } }),
  };
  mock.module('../../tests/web-pc/fixtures/chat', () => ({ withTestCleanup, openPeerChat: async () => chat }));
  mock.module('../../tests/web-pc/fixtures/favorites-and-menu', () => ({ applicationItem: async () => ({ click: async () => {} }) }));
  mock.module('../../tests/web-pc/fixtures/chat-dialogs/empty-draft', () => ({ attachmentTray: () => ({ getByRole: () => preview }) }));
  mock.module('../../tests/web-pc/fixtures/shared-files/loaded-history', () => ({ loadedHistory: async () => [] }));
  mock.module('../../tests/web-pc/fixtures/shared-files/revisions/55cc9b5c2965f744/file', () => ({
    collaborativeForm: async () => ({ dialog, field }),
  }));
  mock.module('../../tests/web-pc/fixtures/shared-files/confirmed-word-disk', () => ({
    async removeConfirmedWord(target: typeof disk, own: typeof removed[number]) {
      expect(target).toBe(disk);
      expect(previewPresent).toBe(false);
      removed.push(own);
    },
  }));
  mock.module('../../tests/web-pc/fixtures/chat-events/disk-receipt', () => ({
    diskFileIntent(_info: TestInfo, name: string) {
      if (mode === 'intent failure' && name === '(пустое имя в запросе)') throw intentError;
      const record: typeof receipts[number] = { name, state: 'attempted' };
      receipts.push(record);
      return {
        created(id: string) {
          if (mode === 'receipt failure' && name === document.name) throw Error('receipt creation failed');
          record.state = 'created';
          record.id = id;
          if (name === document.name) firstConfirmed.resolve();
        },
        removed() { record.state = 'removed'; },
      };
    },
  }));
  const { withAutomaticWord } = await import('../../tests/web-pc/fixtures/shared-files/automatic-word');
  const finished = withAutomaticWord(page, testInfo, form => form.create()).catch(error => error);
  if (mode === 'single') {
    expect(await finished).toBeUndefined();
    expect(removed).toEqual([{ id: document.id, filename: document.name, mime }]);
    expect(receipts.map(receipt => [receipt.state, receipt.id])).toEqual([['removed', document.id], ['removed', document.id]]);
    expect(attachments).toEqual([]);
    return;
  }
  if (mode === 'receipt failure') {
    expect(await finished).toBeInstanceOf(AggregateError);
    expect(removed).toEqual([]);
    expect(previewPresent).toBe(true);
    expect(receipts.map(receipt => receipt.state)).toEqual(['attempted', 'attempted']);
    expect(attachments[0].message).toContain('receipt creation failed');
    return;
  }
  if (mode === 'intent failure') {
    const thrown = await finished;
    expect(thrown).toBeInstanceOf(AggregateError);
    expect(removed).toEqual([]);
    expect(previewPresent).toBe(true);
    expect(receipts).toEqual([{ name: document.name, state: 'created', id: document.id }]);
    expect((thrown as AggregateError).errors[0].cause).toBe(intentError);
    const [{ message, only }] = attachments;
    expect(only).toBe(false);
    expect(message).toContain('POST 1 (получен): {"requested":"","actual":"Фактическое имя.docx","id":"created-id"}');
    expect(message).toContain('POST 1: не удалось записать исходную квитанцию');
    expect(message).toContain(intentError.message);
    return;
  }

  try {
    await Promise.race([cleanupEntered.promise, finished.then(error => { throw error ?? Error('Cleanup did not start'); })]);
    await setImmediate();
    expect(removed).toEqual([]);
    if (mode === 'pending') expect(await finished).toBe(primary);
  } finally {
    secondBody.resolve(mode === 'partial' ? { id: 'second-id' } : document);
  }
  expect(await finished).toBe(primary);
  await setImmediate();
  expect(removed).toEqual([]);
  expect(previewPresent).toBe(true);
  expect(receipts.some(receipt => receipt.state === 'removed')).toBe(false);
  const [{ message, only }] = attachments;
  expect(only).toBe(false);
  expect(message).toContain('Неоднозначные запросы создания DOCX');
  expect(message).toContain('POST 1 (получен): {"requested":"","actual":"Фактическое имя.docx","id":"created-id"}');
  if (mode === 'delayed') {
    expect(message).toContain('POST 2 (получен): {"requested":"Второй запрос","actual":"Фактическое имя.docx","id":"created-id"}');
    expect(receipts.map(receipt => receipt.state)).toEqual(['created', 'created', 'created', 'created']);
  } else if (mode === 'partial') {
    expect(message).toContain('POST 2 (тело JSON): {"requested":"Второй запрос","id":"second-id"}');
    expect(message).toContain('Ответ не содержит ID или фактического имени');
    expect(receipts.map(receipt => receipt.state)).toEqual(['created', 'created', 'created']);
  } else {
    expect(message).toContain('Истёк бюджет ожидания ответа в очистке');
    expect(message).toContain('POST 2 (тело JSON): {"requested":"Второй запрос"}');
    expect(receipts.map(receipt => receipt.state)).toEqual(['created', 'attempted', 'created']);
  }
}

isolatedTest('Word cleanup waits for both observed replies and retains duplicate results', () => checkWordCleanup('delayed'));
isolatedTest('Word cleanup retains both intents when the second reply exceeds the budget', () => checkWordCleanup('pending'));
isolatedTest('Word cleanup retains both intents when the second reply is incomplete', () => checkWordCleanup('partial'));
isolatedTest('Word cleanup removes the one complete creation by its actual ID and name', () => checkWordCleanup('single'));
isolatedTest('Word cleanup retains a creation whose receipt could not be completed', () => checkWordCleanup('receipt failure'));
isolatedTest('Word cleanup retains a creation when the initial intent write fails', () => checkWordCleanup('intent failure'));
