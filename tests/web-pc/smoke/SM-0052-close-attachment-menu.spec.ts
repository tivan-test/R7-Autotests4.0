// Источник: Ввод ручных tests, строка d1557929-4e30-4ef7-b098-c4506a1d0d67
// Редакция: f341d8594f119baaad7896329f9edf5151f52c51bb8bc423672be010afcf8030
import { expect, test } from '@playwright/test';
import { dismissMenus, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';

test('SM-0052 Закрыть меню скрепки в личном чате', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const menu = await test.step('Предусловие. В пустом редакторе личного чата П1 с П2 открыть меню скрепки.', async () => {
      const parent = await openAttachmentMenu(chat);
      await expect(menuOptionIn(parent, 'Фото или видео')).toBeVisible();
      return parent;
    });
    await test.step('1. Нажать на свободное место в переписке.', async () => {
      await dismissMenus(chat);
      // Ожидание 1: После шага 1 меню закрылось, открыт тот же личный чат.
      await expect(menu).toBeHidden();
      await assertClosedMenus(chat);
      await expect(page).toHaveURL(chat.chatUrl);
      await expect(chat.chat).toHaveAttribute('data-state', 'active');
      await expect(chat.input).toBeVisible();
    });
  });
});
