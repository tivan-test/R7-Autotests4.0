import { expect } from '@playwright/test';
import type { PeerChat } from '../chat';
import { readHistory } from '../chat-dialogs/empty-draft';

export async function loadedHistory(chat: PeerChat) {
  await expect(chat.chat).toHaveAttribute('data-state', 'active');
  const noLastMessage = chat.chat.getByTestId('last-message-time').and(chat.page.locator('[data-state="hidden"]'));
  let ids: string[] = [];
  await expect.poll(async () => {
    ids = await readHistory(chat);
    return ids.length > 0 || await noLastMessage.count() === 1;
  }, { message: 'Загружен конец переписки либо чат подтвердил отсутствие последнего сообщения' }).toBe(true);
  return ids;
}
