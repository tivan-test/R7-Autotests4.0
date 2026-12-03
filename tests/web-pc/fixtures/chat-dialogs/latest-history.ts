import { expect, type Page, type Response } from '@playwright/test';
import { openPeerChat, type PeerChat } from '../chat';
import { activeRoom } from '../shared-files/draft-messages';
import { historyTail } from './empty-draft';

// A nonempty virtual window and hidden delayed loading/down indicators do not prove the latest page.
export async function readLatestHistory(chat: PeerChat, lastMessageId: string | null) {
  await expect(chat.history).toBeVisible();
  const down = chat.page.getByTestId('chat-main').getByTestId('chat-scroll-down-button').filter({ visible: true });
  let baseline: string[] | undefined;
  const isLatest = async () => {
    const ids = await chat.history.evaluate(list => {
      if ([...list.classList].some(name => name.startsWith('loading__'))) return null;
      return [...list.querySelectorAll('[data-testid="message-bubble-wrapper"]')].map(row => row.id);
    });
    if (!ids || historyTail(ids, ids.length) === null || (lastMessageId === null ? ids.length !== 0 : ids.at(-1) !== lastMessageId)) return false;
    baseline = ids;
    return true;
  };
  // One normal down action is allowed; its completion alone never establishes the baseline.
  await expect.poll(async () => await isLatest() || await down.isVisible(), {
    message: 'История показала последнее сообщение или доступный переход вниз',
  }).toBe(true);
  if (!baseline) await down.click();
  await expect.poll(isLatest, { message: 'Последняя строка истории совпала со свежим списком чатов' }).toBe(true);
  return baseline!;
}

type HistoryRow = { chatType?: unknown; roomID?: unknown; lastMessage?: unknown };

export function lastMessageForRoom(pages: unknown[], room: string): string | null {
  const matches: HistoryRow[] = [];
  for (const payload of pages) {
    const list = (payload as { data?: { list?: unknown } } | null)?.data?.list;
    if (!Array.isArray(list)) throw Error('Штатный ответ списка чатов не содержит data.list.');
    matches.push(...list.filter((item): item is HistoryRow => !!item && typeof item === 'object' && item.chatType === 1 && item.roomID === room));
  }
  if (matches.length !== 1) throw Error('Штатный список чатов не подтвердил единственный активный личный чат.');
  const last = matches[0].lastMessage;
  if (last === null) return null;
  if (!last || typeof last !== 'object' || !('messageId' in last) || typeof last.messageId !== 'string' || !last.messageId.trim()) {
    throw Error('Штатный список чатов не подтвердил идентификатор последнего сообщения.');
  }
  return last.messageId;
}

// Opt-in for RG-0143. Observe only requests already made by the new UI document; never query the API ourselves.
export async function openPeerChatAtLatest(page: Page, standOrigin: string) {
  return openChatAtLatest(page, standOrigin, () => openPeerChat(page));
}

export async function openChatAtLatest(page: Page, standOrigin: string, openChat: () => Promise<PeerChat>,
  beforeRead?: (chat: PeerChat, lastMessageId: string | null) => Promise<void>) {
  await page.goto('about:blank');
  const pages = new Map<number, Promise<unknown>>();
  const observe = (response: Response) => {
    const request = response.request(), url = new URL(response.url());
    const index = /^\/api\/v2\/user\/history\/([1-9]\d*)\/?$/.exec(url.pathname);
    if (!index || url.origin !== standOrigin || request.method() !== 'GET' || request.isNavigationRequest() || request.frame() !== page.mainFrame()) return;
    // Errors remain explicit data until consumed; no unhandled asynchronous rejection or private response text.
    pages.set(Number(index[1]), response.ok() ? response.json().catch(() => null) : Promise.resolve(null));
  };
  page.on('response', observe);
  try {
    const chat = await openChat();
    const room = await activeRoom(chat);
    await expect.poll(() => pages.has(1), { message: 'Новый документ получил штатную первую страницу чатов' }).toBe(true);
    let last: string | null | undefined;
    await expect.poll(async () => {
      try {
        last = lastMessageForRoom(await Promise.all(pages.values()), room);
        return true;
      } catch { return false; }
    }, { message: 'Свежие страницы списка подтвердили последнее сообщение активного личного чата' }).toBe(true);
    if (beforeRead) await beforeRead(chat, last!);
    const before = await readLatestHistory(chat, last!);
    return { chat, before };
  } finally { page.off('response', observe); }
}
