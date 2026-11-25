// Источник: Ввод ручных tests, строка e2a009d5-ff91-485e-9e97-7ab2fae63406
// Редакция: 363e6ef0dda84d48892a390c442398a53fa8df8be6d9706e217228f82db2869e
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { stickerPicker } from '../fixtures/message-composer/sticker-picker';
import { emojiGridVisible, openStickers, closePicker } from '../fixtures/calls-and-stickers/panel';

test('SM-0087 Переключиться на вкладку «Смайлики»', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  const panel = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePicker(chat, panel.root);
  } }, async () => {
    await test.step('Предусловие. Открыть панель на вкладке «Стикеры».', () => openStickers(chat));
    await test.step('1. Нажать вкладку «Смайлики».', async () => {
      await panel.smiles.click();
      // Ожидание 1: После шага 1 вкладка «Смайлики» выделена, видна сетка эмодзи.
      await expect(panel.smiles).toHaveAttribute('data-state', 'active');
      await expect.poll(() => emojiGridVisible(panel.tabs)).toBe(true);
    });
    await test.step('Постусловие. Закрыть панель.', () => closePicker(chat, panel.root));
  });
});
