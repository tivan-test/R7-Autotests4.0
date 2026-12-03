import { expect, test } from 'bun:test';
import type { Frame, Locator, Page, Request, Response } from '@playwright/test';
import { loadedChats } from '../../tests/web-pc/fixtures/chat-list/loaded-chats';

const history = 'https://api.invalid/api/user/history/1/?language=ru';
const target = 'TEST_Группа_3a5dbb39';
const searchUrl = 'https://api.invalid/api/search?history=1&type=2&page=1&size=3&keyword=' + encodeURIComponent(target);
type RequestFields = { url?: string; method?: string; childFrame?: boolean; navigation?: boolean };
type SendRequest = (response: Request['response'], fields?: RequestFields) => Promise<void>;
type SearchAction = (name: string, request: SendRequest) => Promise<void>;

function historyReply(...names: string[]) {
  const list = names.map(name => ({ chatType: 3, room: { name } }));
  return reply(JSON.stringify({ data: { list } }));
}

function searchReply(names: string[], count = names.length) {
  const list = names.map((name, i) => ({ _id: 'room-' + i, name }));
  return reply(JSON.stringify({ data: { groups: { list, count } } }));
}

function reply(body: string, status = 200): Response {
  return {
    ok: () => status >= 200 && status < 300,
    status: () => status,
    json: async () => JSON.parse(body),
  } as Response;
}

function chatPage(options: {
  leaveDocument?: Promise<void>;
  navigate(url: string, request: SendRequest): Promise<void>;
  search?: SearchAction;
  searchNames?: () => string[];
  waitForList?: () => Promise<void>;
  countRows?: () => Promise<number>;
}) {
  const events: string[] = [];
  const mainFrame = {} as Frame;
  const childFrame = {} as Frame;
  const subscribed = Promise.withResolvers<void>();
  const listChecked = Promise.withResolvers<void>();
  let dispatch: ((request: Request) => Promise<void>) | undefined;
  let rejectRequest: ((reason: Error) => void) | undefined;
  let inputValue = '';
  const rows = {
    filter(filter: unknown) {
      expect(filter).toEqual({ visible: true });
      return rows;
    },
    async count() {
      events.push('rows');
      return options.countRows?.() ?? 0;
    },
  };
  const page: Pick<Page, 'goto' | 'mainFrame' | 'waitForRequest' | 'getByTestId'> = {
    async goto(url) {
      events.push('goto:' + url);
      if (url === 'about:blank') await options.leaveDocument;
      else await options.navigate(url, request);
      return null;
    },
    mainFrame: () => mainFrame,
    waitForRequest(predicate, waitOptions) {
      if (typeof predicate !== 'function') throw Error('Expected a request predicate');
      events.push('subscribed');
      return new Promise((resolve, reject) => {
        dispatch = async candidate => {
          if (await predicate(candidate)) {
            dispatch = undefined;
            resolve(candidate);
          }
        };
        rejectRequest = reject;
        waitOptions?.signal?.addEventListener('abort', () => {
          dispatch = undefined;
          reject(Error('Request wait cancelled'));
        }, { once: true });
        subscribed.resolve();
      });
    },
    getByTestId(id) {
      if (id === 'users-search-input') return {
        async inputValue() { return inputValue; },
        async fill(value: string) {
          events.push('fill:' + value);
          inputValue = value;
          if (value) await options.search?.(value, request);
        },
      } as unknown as Locator;
      if (id === 'search-results-title') return {
        async waitFor(state: unknown) {
          expect(state).toEqual({ state: 'visible' });
          events.push('search heading');
        },
      } as unknown as Locator;
      if (id === 'search-result-groups') return {
        getByTestId(id: string) {
          expect(id).toBe('name-search-item');
          return {
            filter(filter: unknown) {
              expect(filter).toEqual({ visible: true });
              return {
                async allTextContents() {
                  events.push('search rows');
                  return options.searchNames?.() ?? [];
                },
              };
            },
          };
        },
      } as unknown as Locator;
      expect(id).toBe('chats-list');
      return {
        async waitFor(state: unknown) {
          expect(state).toEqual({ state: 'visible' });
          events.push('list');
          listChecked.resolve();
          await options.waitForList?.();
        },
        getByTestId(id: string) {
          expect(id).toBe('chat-item');
          return rows;
        },
      } as unknown as Locator;
    },
  };
  async function request(response: Request['response'], {
    url = history, method = 'GET', childFrame: fromChild = false, navigation = false,
  }: RequestFields = {}) {
    await dispatch?.({
      method: () => method,
      url: () => url,
      isNavigationRequest: () => navigation,
      frame: () => fromChild ? childFrame : mainFrame,
      response,
    } as Request);
  }
  return {
    page: page as Page, events, request, subscribed: subscribed.promise, listChecked: listChecked.promise,
    rejectMissingRequest: () => rejectRequest?.(Error('No matching request')),
  };
}

test('chat list waits for the response to the fresh invite navigation and accepts an empty page', async () => {
  const invitation = 'https://app.invalid/#join/test-invite';
  const blankDocument = Promise.withResolvers<void>();
  const oldResponse = Promise.withResolvers<Response>();
  const newResponse = Promise.withResolvers<Response>();
  const responseRequested = Promise.withResolvers<void>();
  const listVisible = Promise.withResolvers<void>();
  const actor = chatPage({
    leaveDocument: blankDocument.promise,
    waitForList: () => listVisible.promise,
    async navigate(url, request) {
      expect(url).toBe(invitation);
      const unrelated = async () => { throw Error('Unrelated request selected'); };
      await request(unrelated, { method: 'POST' });
      await request(unrelated, { url: history.replace('/1/', '/2/') });
      await request(unrelated, { childFrame: true });
      await request(unrelated, { navigation: true });
      await request(() => {
        responseRequested.resolve();
        return newResponse.promise;
      });
    },
  });
  let finished = false;
  const loading = loadedChats(actor.page, target, invitation).then(() => { finished = true; });
  expect(actor.events).toEqual(['goto:about:blank']);
  await actor.request(() => oldResponse.promise);
  blankDocument.resolve();
  await responseRequested.promise;
  expect(actor.events).toEqual(['goto:about:blank', 'subscribed', 'goto:' + invitation]);
  oldResponse.resolve(reply('{"data":{"list":[]}}'));
  await oldResponse.promise;
  expect(actor.events).not.toContain('list');

  newResponse.resolve(reply('{"data":{"list":[]}}'));
  await actor.listChecked;
  expect(finished).toBe(false);
  listVisible.resolve();
  await loading;
  expect(actor.events.at(-1)).toBe('list');
});

test('nonempty history waits past the first zero count for a visible chat row', async () => {
  const firstCount = Promise.withResolvers<void>();
  let rendered = 0;
  const actor = chatPage({
    async navigate(url, request) {
      expect(url).toBe('/chats');
      await request(async () => historyReply('Another chat'));
    },
    async countRows() {
      firstCount.resolve();
      return rendered;
    },
  });
  let finished = false;
  const loading = loadedChats(actor.page, target).then(() => { finished = true; });
  await firstCount.promise;
  expect(finished).toBe(false);
  rendered = 1;
  await loading;
  expect(actor.events.slice(-3)).toEqual(['list', 'rows', 'rows']);
});

test.each([
  ['missing response', null, 'остался без ответа'],
  ['HTTP error', reply('{"data":{"list":[]}}', 503), 'HTTP 503'],
  ['invalid JSON', reply('{'), 'не удалось прочитать JSON'],
  ['missing list', reply('{"data":{}}'), 'не вернул список чатов в data.list'],
  ['nonarray list', reply('{"data":{"list":{}}}'), 'не вернул список чатов в data.list'],
  ['room without a name', reply('{"data":{"list":[{"chatType":3,"room":{}}]}}'), 'некорректную строку истории'],
] as const)('rejects %s before using the rendered list', async (_name, response, error) => {
  const actor = chatPage({
    async navigate(_url, request) { await request(async () => response); },
  });
  await expect(loadedChats(actor.page, target)).rejects.toThrow(error);
  expect(actor.events).not.toContain('list');
});

test('rejects when navigation emits no matching chat history request', async () => {
  const actor = chatPage({ navigate: async () => {} });
  const result = loadedChats(actor.page, target).catch((error: unknown) => error);
  await actor.subscribed;
  actor.rejectMissingRequest();
  expect(await result).toEqual(Error('No matching request'));
  expect(actor.events).not.toContain('list');
});

test('rejects absence when history contains the target but only another chat is rendered', async () => {
  const rendered = ['Another chat'];
  const actor = chatPage({
    async navigate(_url, request) {
      await request(async () => historyReply('Another chat', target));
    },
    countRows: async () => rendered.length,
  });
  const verifyAbsence = async () => {
    const confirmGroupSearch = await loadedChats(actor.page, target);
    await confirmGroupSearch();
    expect(rendered.filter(name => name === target)).toHaveLength(0);
  };
  try {
    await expect(verifyAbsence()).rejects.toThrow(target);
    expect(actor.events).not.toContain('list');
  } finally {
    rendered.push(target);
  }
});

function pageWithGroupSearch(search: SearchAction, searchNames?: () => string[]) {
  return chatPage({
    async navigate(url, request) {
      expect(url).toBe('/chats');
      await request(async () => historyReply('Another chat'));
    },
    search,
    searchNames,
    countRows: async () => 1,
  });
}

test('waits for the main-frame search for this group and for the UI to show the completed results', async () => {
  const pendingSearch = Promise.withResolvers<Response>();
  const selectedRequest = Promise.withResolvers<void>();
  const firstRenderCheck = Promise.withResolvers<void>();
  const staleSearch = Promise.withResolvers<Response>();
  let rendered: string[] = [];
  const actor = pageWithGroupSearch(async (name, request) => {
    expect(name).toBe(target);
    const unrelated = async () => { throw Error('Wrong search request selected'); };
    await request(unrelated, { url: searchUrl.replace(encodeURIComponent(target), 'old-name') });
    await request(unrelated, { url: searchUrl.replace('type=2', 'type=3') });
    await request(unrelated, { url: searchUrl.replace('page=1', 'page=2') });
    await request(unrelated, { url: searchUrl.replace('/api/search', '/search') });
    await request(unrelated, { url: searchUrl.replace('api.invalid', 'different.invalid') });
    await request(unrelated, { url: searchUrl, childFrame: true });
    await request(() => {
      selectedRequest.resolve();
      return pendingSearch.promise;
    }, { url: searchUrl });
  }, () => {
    firstRenderCheck.resolve();
    return rendered;
  });
  const confirm = await loadedChats(actor.page, target);
  await actor.request(() => staleSearch.promise, { url: searchUrl });
  let finished = false;
  const finding = confirm().then(() => { finished = true; });
  await selectedRequest.promise;
  staleSearch.resolve(searchReply([]));
  await staleSearch.promise;
  expect(actor.events).not.toContain('search heading');
  expect(finished).toBe(false);

  pendingSearch.resolve(searchReply(['A similarly named group']));
  await firstRenderCheck.promise;
  expect(finished).toBe(false);
  rendered = ['A similarly named group'];
  await finding;
  expect(actor.events.slice(-2)).toEqual(['fill:', 'list']);
});

test('accepts a complete empty result for the unique name and restores the original list', async () => {
  const actor = pageWithGroupSearch(async (_name, request) => {
    await request(async () => searchReply([]), { url: searchUrl });
  });
  await (await loadedChats(actor.page, target))();
  expect(actor.events.slice(-5)).toEqual(['fill:' + target, 'search heading', 'search rows', 'fill:', 'list']);
});

test.each([
  ['a target outside the rendered history page', searchReply([target]), 'Поиск вернул группу'],
  ['a target that might be on an unseen search page', searchReply(['Another group'], 2), 'неполную'],
  ['a full search page without proven exhaustion', searchReply(['One', 'Two', 'Three']), 'неполную'],
  ['missing search response', null, 'остался без ответа'],
  ['failed search HTTP response', reply('{}', 500), 'HTTP 500'],
  ['malformed search JSON', reply('{'), 'не удалось прочитать JSON'],
  ['missing groups result', reply('{"data":{}}'), 'data.groups.list'],
  ['malformed group row', reply('{"data":{"groups":{"list":[null],"count":1}}}'), 'data.groups.list'],
  ['invalid group count', reply('{"data":{"groups":{"list":[],"count":"0"}}}'), 'data.groups.count'],
] as const)('rejects %s before accepting a UI absence', async (_name, response, error) => {
  const actor = pageWithGroupSearch(async (_name, request) => {
    await request(async () => response, { url: searchUrl });
  });
  const confirm = await loadedChats(actor.page, target);
  await expect(confirm()).rejects.toThrow(error);
  expect(actor.events).not.toContain('search rows');
});
