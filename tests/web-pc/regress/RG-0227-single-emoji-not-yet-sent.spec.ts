// Источник: Ввод ручных tests, строка 5656679f-3a05-414b-9e4e-cd7545ae7fe4
// Редакция: 8aea239f9546f3c035141ba3bdef7cc98406c83a8c77dc5b742d02ffa5926bfe
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { messageIds } from '../fixtures/chat-dialogs/empty-draft';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';

test('RG-0227 Добавить 😀 в пустой черновик', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  const socket=observeMessageCount(page);
  await withEmojiDraft(page, testInfo, '', async f => {
    await expect.poll(socket.live).toBe(true);
    const previousCount=socket.sent();
    await test.step('1. В сетке нажать на улыбающееся лицо 😀.', () => f.choose('😀'));
    await test.step('2. Посмотреть поле ввода и последнее сообщение в чате до нажатия отправки.', async () => {
      // Ожидание 1: После шага 2 в поле ввода виден выбранный 😀. В истории ещё нет нового сообщения с этим смайликом.
      await expect(f.chat.input).toHaveText('😀');
      await expect.poll(async()=> (await messageIds(f.chat)).at(-1)).toBe(f.before.at(-1));
      expect(socket.sent()).toBe(previousCount);
    });
  }, () => openPeerChatAtLatest(page, new URL(baseURL).origin));
});
