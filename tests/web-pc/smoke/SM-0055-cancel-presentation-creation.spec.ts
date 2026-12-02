// Источник: Ввод ручных tests, строка e42c7fdf-dcd1-444b-bed6-f7185bd94c49
// Редакция: 9c79d23307d0c40a20365177d32c3ee3d9b454bd161d3dd2d55f44aa73bcf7f3
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissFileDialog, dismissOpenMenus, fileDialog, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { attachmentTray, expectEmptyDraft } from '../fixtures/chat-dialogs/empty-draft';

test('SM-0055 Отменить создание презентации и проверить отсутствие вложения', {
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
    await test.step('Предусловие. Открыть окно «Создание Презентации» с пустым полем названия.', async () => {
      const submenu = await openFileMenu(chat);
      openedForm = true;
      await menuOptionIn(submenu, 'Создать презентацию').click();
      await expect(dialog.getByText('Создание Презентации', { exact: true })).toBeVisible();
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
