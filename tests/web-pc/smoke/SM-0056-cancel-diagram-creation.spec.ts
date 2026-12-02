// Источник: Ввод ручных tests, строка 06536dc9-10f7-4e63-84eb-7861d2fdb42c
// Редакция: 2a25bc5bed59067315c6d11f8f472a90e344d697a359c30c6e970fd4b70c05f2
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissFileDialog, dismissOpenMenus, fileDialog, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { attachmentTray, expectEmptyDraft } from '../fixtures/chat-dialogs/empty-draft';

test('SM-0056 Отменить создание схемы и проверить отсутствие вложения', {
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
    await test.step('Предусловие. Открыть окно «Создание Схемы» с пустым полем названия.', async () => {
      const submenu = await openFileMenu(chat);
      openedForm = true;
      await menuOptionIn(submenu, 'Создать схему').click();
      await expect(dialog.getByText('Создание Схемы', { exact: true })).toBeVisible();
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
