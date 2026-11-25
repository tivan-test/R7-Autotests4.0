import { expect, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat as openFirst, withTestCleanup, type PeerChat } from '../chat';
import { confirmedMessage, observeOwnSends } from '../chat-map/confirmed-message';
import { peerView } from '../chat-map/new-private-message';
import { participantName } from '../calls-and-stickers/call';

type ObservedChat = PeerChat & { transport: ReturnType<typeof observeOwnSends> };

export async function openPeerChat(page: Page): Promise<ObservedChat> {
  const transport = observeOwnSends(page);
  return { ...await openFirst(page), transport };
}

export async function secondChat(page: Page): Promise<ObservedChat> {
  const transport = observeOwnSends(page);
  const history = await peerView(page);
  const chat = page.getByTestId('chats-list').getByTestId('chat-item').filter({ has: page.getByTestId('chat-name').getByText(participantName(1), { exact: true }) });
  const input = page.getByTestId('chat-keyboard-input');
  await expect(input).toHaveText('');
  return { transport, page, chat, input, history, chatUrl: page.url(), attachment: page.getByTestId('chat-keyboard-attachment-button') };
}

export async function withNewText(chat: ObservedChat, testInfo: TestInfo, body: (f: { text: string; identity: Awaited<ReturnType<typeof confirmedMessage>>;
  send(): Promise<ReturnType<Page['getByTestId']>> }) => Promise<void>) {
  const text = 'TEST_Сообщение_' + crypto.randomUUID();
  const identity = confirmedMessage(chat, chat.transport);
  let sent = false;
  await withTestCleanup({ page: chat.page, testInfo, cleanup: async () => {
    if (sent) {
      await chat.page.goto(chat.chatUrl);
      await expect(chat.chat).toBeVisible();
      await expect(chat.chat.getByTestId('chat-details')).toHaveClass(/\bcontact-private\b/);
      if (await chat.chat.getAttribute('data-state') !== 'active') await chat.chat.click();
      await expect(chat.chat).toHaveAttribute('data-state', 'active');
      await identity.cleanup();
    }
  } }, () => body({ text, identity, async send() {
    await chat.input.fill(text);
    sent = true;
    await identity.send(() => chat.input.press('Enter'));
    const row = await identity.identify();
    await expect(row.getByTestId('message-text')).toContainText(text);
    return row;
  } }));
}

export function forwardPanel(page: Page) {
  return { heading: page.getByText('Пересылка сообщений', { exact: true }).filter({ visible: true }),
    hint: page.getByText('Для пересылки сообщений выберите нужные чаты или воспользуйтесь поиском', { exact: true }).filter({ visible: true }) };
}


export async function blankHistory(history: ReturnType<Page['getByTestId']>) {
  const blank = await history.evaluate(list => {
    const rect = list.getBoundingClientRect();
    const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    const interactive = 'button,a,input,textarea,select,label,[role="button"],[role="link"],[role="menuitem"],[onclick],[tabindex]:not([tabindex="-1"])';
    for (let y = top + 4; y < bottom - 4; y += 12) {
      for (let x = left + 4; x < right - 4; x += 12) {
        const hit = document.elementFromPoint(x, y);
        if (!(hit instanceof HTMLElement) || !list.contains(hit) || !['DIV', 'UL', 'LI'].includes(hit.tagName)) continue;
        // MessageVirtualList renders layout elements between the viewport and its bubbles.
        if (hit.closest('[data-testid="message-bubble-wrapper"]') || hit.isContentEditable || getComputedStyle(hit).cursor === 'pointer') continue;
        const control = hit.closest(interactive);
        if (control && list.contains(control) && control !== list) continue;
        if ([...hit.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) continue;
        return { x, y };
      }
    }
    throw Error('В истории не найдено свободное место вне сообщений и элементов управления.');
  });
  await history.page().mouse.click(blank.x, blank.y);
}
