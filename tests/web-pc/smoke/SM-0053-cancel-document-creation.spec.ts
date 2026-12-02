// Источник: Ввод ручных tests, строка b9cd079a-eded-4041-9a8c-4d1ef4d6d9a6
// Редакция: cf2a6499a9d1e6e486f56ff3df5c8c05bcb67e245487198ace78a4a6bc531361
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissFileDialog, dismissOpenMenus, fileDialog, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { attachmentTray, expectEmptyDraft } from '../fixtures/chat-dialogs/empty-draft';

test('SM-0053 Отменить создание документа и проверить отсутствие вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  const dialog = fileDialog(page);
  await assertClosedMenus(chat);
  await expect(dialog).toBeHidden();
  await expectEmptyDraft(chat);
  let openedForm = false;
  await withTestCleanup({ page, testInfo, cleanup: () =>
    openedForm ? dismissFileDialog(chat, dialog) : dismissOpenMenus(chat),
  }, async () => {
    await test.step('Предусловие. Открыть окно «Создание Документа» с пустым полем названия.', async () => {
      const submenu = await openFileMenu(chat);
      openedForm = true;
      await menuOptionIn(submenu, 'Создать документ').click();
      await expect(dialog.getByText('Создание Документа', { exact: true })).toBeVisible();
      const name = dialog.getByRole('textbox');
      await expect(name).toBeEditable();
      await expect(name).toHaveValue('');
    });
    await test.step('1. Нажать «Отменить».', async () => {
      await dialog.getByRole('button', { name: /^отменить$/i }).click();
      // Ожидание 1: После шага 1 окно закрылось. П1 вернулся в чат с П2, у поля сообщения нет нового вложения.
      await expect(dialog).toBeHidden();
      await assertSameChat(chat);
      await expect(attachmentTray(chat)).toHaveCount(1);
      await expect(attachmentTray(chat)).toBeEmpty();
    });
  });
});
