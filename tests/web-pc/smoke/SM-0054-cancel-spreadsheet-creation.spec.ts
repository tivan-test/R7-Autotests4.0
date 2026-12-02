// Источник: Ввод ручных tests, строка 47864f3c-c1ce-4e7b-a464-48f94326bf91
// Редакция: 8a40b571533da7997bc7c8a353f376cf74140630d0bfea1522d1f19bbba00e90
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissFileDialog, dismissOpenMenus, fileDialog, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { attachmentTray, expectEmptyDraft } from '../fixtures/chat-dialogs/empty-draft';

test('SM-0054 Отменить создание таблицы и проверить отсутствие вложения', {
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
    await test.step('Предусловие. Открыть окно «Создание Таблицы» с пустым полем названия.', async () => {
      const submenu = await openFileMenu(chat);
      openedForm = true;
      await menuOptionIn(submenu, 'Создать таблицу').click();
      await expect(dialog.getByText('Создание Таблицы', { exact: true })).toBeVisible();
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
