// Источник: Ввод ручных tests, строка 1e35dceb-f4b7-42e0-9626-c3c57c24a739
// Редакция: 7bb2e9e18310136bb8e2ec9156d381e632ab05b68828dd2243761ed922fc4304
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { messageIds } from '../fixtures/chat-dialogs/empty-draft';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';

test('RG-0229 Удалить один смайлик клавишей Backspace, сохранив текст', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  const socket=observeMessageCount(page);
  await withEmojiDraft(page, testInfo, 'TEST_', async f => {
    await expect.poll(socket.live).toBe(true);
    const previousCount=socket.sent();
    await f.choose('😀');
    await expect(f.chat.input).toHaveText('TEST_😀');
    await test.step('1. Поставить курсор сразу после 😀.', () => f.chat.input.press('End'));
    await test.step('2. Нажать Backspace один раз.', () => f.chat.input.press('Backspace'));
    await test.step('3. Проверить оставшийся текст и конец переписки.', async () => {
      // Ожидание 1: После шага 3 в поле осталось TEST_. Смайлик исчез целиком, нового сообщения в истории нет.
      await expect(f.chat.input).toHaveText('TEST_');
      await expect.poll(async()=> (await messageIds(f.chat)).at(-1)).toBe(f.before.at(-1));
      expect(socket.sent()).toBe(previousCount);
    });
  }, () => openPeerChatAtLatest(page, new URL(baseURL).origin));
});
