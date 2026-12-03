// Источник: Ввод ручных tests, строка c6848f06-77ec-4aab-9530-92699780149a
// Редакция: d1bc0a713fb8a5f1f7a2d4e9865e94a19f5673abdab074a717450e2bca40bee6
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { assertSameChat, withTestCleanup } from '../fixtures/chat';
import { stickerPicker } from '../fixtures/message-composer/sticker-picker';
import { messageIds } from '../fixtures/chat-dialogs/empty-draft';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';
import { openStickers, closePicker } from '../fixtures/calls-and-stickers/panel';

test('SM-0089 Закрыть открытую вкладку стикеров без отправки', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  const socket=observeMessageCount(page);
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  const { chat, before: initialHistory } = await openPeerChatAtLatest(page, new URL(baseURL).origin);
  await expect.poll(socket.live).toBe(true);
  const initialSent=socket.sent();
  const panel = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePicker(chat, panel.root);
  } }, async () => {
    const original = await test.step('Предусловие. Записать последнее сообщение и открыть вкладку «Стикеры».', async () => {
      const original = initialHistory;
      expect(original.length).toBeGreaterThan(0);
      await openStickers(chat);
      return original;
    });
    await test.step('1. Нажать на свободное место в переписке.', async () => {
      await closePicker(chat, panel.root);
      // Ожидание 1: После шага 1 панель закрылась, в чате не появилось сообщения.
      await expect(panel.root).toBeHidden();
      await assertSameChat(chat);
      await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(original.at(-1));
      expect(socket.sent()).toBe(initialSent);
    });
  });
});
