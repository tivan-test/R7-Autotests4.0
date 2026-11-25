// Источник: Ввод ручных tests, строка 6c69959f-799c-474e-b46d-0f47913727a7
// Редакция: 813355e965bf906a725e480ddf7d306e688411a3db2c59bd575062017d6a8786
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { closePanel, stickerPicker } from '../fixtures/message-composer/sticker-picker';

test('SM-0066 Открыть панель смайликов', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с П2 и проверить пустое поле.', () =>
    openPeerChat(page));
  const panel = stickerPicker(chat);
  await expect(panel.root).toBeHidden();
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePanel(chat, panel.root);
  } }, async () => {
    await test.step('1. В правом конце поля сообщения открыть панель значком улыбающегося лица.', async () => {
      await panel.toggle.click();
      // Ожидание 1: После шага 1 над полем ввода открылась панель с вкладками «Смайлики» и «Стикеры».
      await expect(panel.smiles).toBeVisible();
      await expect(panel.stickers).toBeVisible();
      await expect.poll(async () => {
        const [tabs, input] = await Promise.all([panel.tabs.boundingBox(), chat.input.boundingBox()]);
        return !!tabs && !!input && tabs.y + tabs.height <= input.y;
      }).toBe(true);
    });
    await test.step('Постусловие. Закрыть панель нажатием на свободное место переписки.', () =>
      closePanel(chat, panel.root));
  });
});
