// Источник: Ввод ручных tests, строка 415118bc-3b79-4fd9-91a9-19d33d2da6c6
// Редакция: ec197fe705d8c4bfe602fd42847b2040a8d9c7526607e99ab4c3d48400594de1
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissFileDialog, dismissOpenMenus, fileDialog, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';

test('SM-0058 Открыть форму создания схемы', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с тестовым П2 и проверить пустое поле.', () =>
    openPeerChat(page));
  const dialog = fileDialog(page);
  const cancel = dialog.getByRole('button', { name: /^отменить$/i });
  await assertClosedMenus(chat);
  await expect(dialog).toBeHidden();
  let requestedFile = false;
  await withTestCleanup({ page, testInfo, cleanup: () =>
    requestedFile ? dismissFileDialog(chat, dialog) : dismissOpenMenus(chat),
  }, async () => {
    const option = await test.step('Предусловие. Открыть подменю «Документ для совместной работы».', async () => {
      const submenu = await openFileMenu(chat);
      const item = menuOptionIn(submenu, 'Создать схему');
      await expect(item).toBeVisible();
      return item;
    });
    await test.step('1. Нажать «Создать схему».', async () => {
      requestedFile = true;
      await option.click();
      // Ожидание 1: После шага 1 открыто окно «Создание Схемы» с полем «Новая Схема» и кнопками «Отменить» и «Создать».
      await expect(dialog.getByText('Создание Схемы', { exact: true })).toBeVisible();
      const field = dialog.getByRole('textbox');
      await expect(field).toBeVisible();
      await expect(field).toBeEditable();
      await expect(field).toHaveAttribute('placeholder', 'Новая Схема');
      await expect(cancel).toBeVisible();
      await expect(dialog.getByRole('button', { name: /^создать$/i })).toBeVisible();
    });
    await test.step('Постусловие. Нажать «Отменить» и вернуться в тот же чат.', async () => {
      await cancel.click();
      await expect(dialog).toBeHidden();
      await assertSameChat(chat);
    });
  });
});
