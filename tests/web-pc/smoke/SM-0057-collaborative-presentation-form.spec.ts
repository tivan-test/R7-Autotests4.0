// Источник: Ввод ручных tests, строка 9d40c99d-5a0e-4e0f-8693-cdea0bf91452
// Редакция: 912d4510a2278c1accb4b0c7139193c75410ab0c00457a35fdb321bc4ef23875
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissFileDialog, dismissOpenMenus, fileDialog, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';

test('SM-0057 Открыть форму создания презентации', {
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
      const item = menuOptionIn(submenu, 'Создать презентацию');
      await expect(item).toBeVisible();
      return item;
    });
    await test.step('1. Нажать «Создать презентацию».', async () => {
      requestedFile = true;
      await option.click();
      // Ожидание 1: После шага 1 открыто окно «Создание Презентации» с полем «Новая Презентация» и кнопками «Отменить» и «Создать».
      await expect(dialog.getByText('Создание Презентации', { exact: true })).toBeVisible();
      const field = dialog.getByRole('textbox');
      await expect(field).toBeVisible();
      await expect(field).toBeEditable();
      await expect(field).toHaveAttribute('placeholder', 'Новая Презентация');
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
