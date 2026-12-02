// Источник: Ввод ручных tests, строка 998ae618-c1fb-4185-ab4b-cb599bcbef29
// Редакция: 4fda011cdf7d825dde8b613816b4b949ecc069aa69db5dcf843d604d3847d4f2
import { expect, test } from '@playwright/test';
import { browserIdForProject } from '../../../automation/runner/selection';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, historyTail, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

test('SM-0062 Открыть выбор совместного документа с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, browserId: browserIdForProject(testInfo.project.name), testInfo }, async (product, picker) => {
    const chat = await openPeerChat(product);
    await assertClosedMenus(chat);
    await expectEmptyDraft(chat);
    const history = await readHistory(chat);
    await withTestCleanup({ page: product, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
      const menu = await openFileMenu(chat);
      const command = menuOptionIn(menu, 'Загрузить документ с устройства');
      await expect(command).toBeVisible();
      await test.step('1. Нажать «Загрузить документ с устройства».', async () => {
        await picker.verifyAndCancel(command, dialog => {
          // Ожидание 1: После шага 1 открылось системное окно выбора файла с компьютера.
          expect(dialog.role).toBe('GtkFileChooserDialog');
        });
      });
      await test.step('Постусловие. После подтверждённой браузером отмены вернуться в исходный чат.', async () => {
        await dismissOpenMenus(chat);
        await assertClosedMenus(chat);
        await assertSameChat(chat);
        await expectEmptyDraft(chat);
        await expect.poll(async () => historyTail(await messageIds(chat), history.length)).toEqual(history);
      });
    });
  });
});
