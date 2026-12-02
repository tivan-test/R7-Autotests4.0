// Источник: Ввод ручных tests, строка 6f039912-4f72-40ca-966d-cb7ae8fd6f53
// Редакция: ac3ce40ad95ac64d9b68deb0df4a69506bec3bce915d84db58b639570508f568
import { expect, test } from '@playwright/test';
import { browserIdForProject } from '../../../automation/runner/selection';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, historyTail, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

test('SM-0065 Открыть выбор аудиофайла с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, browserId: browserIdForProject(testInfo.project.name), testInfo }, async (product, picker) => {
    const chat = await openPeerChat(product);
    await assertClosedMenus(chat);
    await expectEmptyDraft(chat);
    const history = await readHistory(chat);
    await withTestCleanup({ page: product, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
      const menu = await openAttachmentMenu(chat);
      const command = menuOptionIn(menu, 'Аудиофайл');
      await expect(command).toBeVisible();
      await test.step('1. Нажать «Аудиофайл».', async () => {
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
