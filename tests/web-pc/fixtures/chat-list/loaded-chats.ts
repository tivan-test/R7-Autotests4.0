import { expect, type Page, type Request } from '@playwright/test';

const firstHistoryPage = /\/user\/history\/1\/?$/;

async function getUiRequest(page: Page, matches: (url: URL) => boolean, action: () => Promise<unknown>) {
  const pending = new AbortController();
  const [request] = await Promise.all([
    page.waitForRequest(candidate => candidate.method() === 'GET' &&
      matches(new URL(candidate.url())) && !candidate.isNavigationRequest() && candidate.frame() === page.mainFrame(), { signal: pending.signal }),
    action(),
  ]).finally(() => pending.abort());
  return request;
}

async function readReply(request: Request, subject: string) {
  const response = await request.response();
  if (!response) throw Error(`${subject}: запрос остался без ответа.`);
  if (!response.ok()) throw Error(`${subject}: HTTP ${response.status()}.`);
  return response.json().catch(() => {
    throw Error(`${subject}: не удалось прочитать JSON.`);
  });
}

export async function loadedChats(page: Page, groupName: string, destination = '/chats') {
  // Отделяем этот переход от запросов предыдущего документа и заново открываем даже hash-ссылку.
  await page.goto('about:blank');
  const request = await getUiRequest(page, url => firstHistoryPage.test(url.pathname), () => page.goto(destination));
  const payload: { data?: { list?: unknown } } | null = await readReply(request, 'Первая страница чатов');
  const items = payload?.data?.list;
  if (!Array.isArray(items)) throw Error('Сервер не вернул список чатов в data.list.');
  for (const item of items) {
    if (typeof item?.chatType !== 'number' || (item.chatType === 3 && typeof item.room?.name !== 'string')) {
      throw Error('Первая страница чатов содержит некорректную строку истории.');
    }
    if (item.chatType === 3 && item.room.name === groupName) {
      throw Error(`Группа «${groupName}» уже присутствует в свежем ответе истории чатов.`);
    }
  }

  const list = page.getByTestId('chats-list');
  await list.waitFor({ state: 'visible' });
  if (items.length) {
    const visibleItems = list.getByTestId('chat-item').filter({ visible: true });
    await expect.poll(() => visibleItems.count()).toBeGreaterThan(0);
  }

  const historyUrl = new URL(request.url());
  return async function confirmGroupSearch() {
    const input = page.getByTestId('users-search-input');
    await expect.poll(() => input.inputValue()).toBe('');
    const search = await getUiRequest(page, url => url.origin === historyUrl.origin &&
      url.pathname.replace(/\/$/, '') === historyUrl.pathname.replace(firstHistoryPage, '/search') &&
      url.searchParams.get('type') === '2' && url.searchParams.get('history') === '1' &&
      url.searchParams.get('page') === '1' && url.searchParams.get('keyword') === groupName,
    () => input.fill(groupName));
    const result: { data?: { groups?: { list?: unknown; count?: unknown } } } | null =
      await readReply(search, 'Поиск группы');
    const groups = result?.data?.groups;
    if (!Array.isArray(groups?.list) || typeof groups.count !== 'number' ||
        !Number.isSafeInteger(groups.count) || groups.count < 0 ||
        groups.list.some(item => typeof item?.name !== 'string' || typeof item?._id !== 'string' || !item._id)) {
      throw Error('Поиск группы не вернул корректные data.groups.list и data.groups.count.');
    }
    const names = groups.list.map((item: { name: string }) => item.name);
    if (names.includes(groupName)) throw Error(`Поиск вернул группу «${groupName}».`);

    const size = Number(new URL(search.url()).searchParams.get('size'));
    // Полное случайное имя сужает поиск. Заполненную страницу нельзя считать всем результатом.
    if (!Number.isSafeInteger(size) || size <= 0 || groups.count !== names.length || names.length >= size) {
      throw Error('Поиск группы вернул неполную или несогласованную выдачу.');
    }
    await expect.poll(() => input.inputValue()).toBe(groupName);
    await page.getByTestId('search-results-title').waitFor({ state: 'visible' });
    const results = page.getByTestId('search-result-groups').getByTestId('name-search-item').filter({ visible: true });
    await expect.poll(() => results.allTextContents()).toEqual(names);
    await input.fill('');
    await list.waitFor({ state: 'visible' });
  };
}
