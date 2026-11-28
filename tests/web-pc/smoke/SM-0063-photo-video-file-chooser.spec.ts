// Источник: Ввод ручных tests, строка 80606125-622f-46c4-9a4f-bff97b535495
// Редакция: 33f7d36868743a40f64a6559dcfb84c579c5f75418764890992b2fdae0351615
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, historyTail, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

// eslint-disable-next-line playwright/no-skipped-test -- Поле выбора файла наблюдается через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Проверка системного выбора в Runner требует браузер Chromium');

test('SM-0063 Открыть выбор фото или видео с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL, channel }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, channel }, async (product, picker) => {
    const chat = await openPeerChat(product);
    await assertClosedMenus(chat);
    await expectEmptyDraft(chat);
    const history = await readHistory(chat);
    await withTestCleanup({ page: product, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
      const menu = await openAttachmentMenu(chat);
      const command = menuOptionIn(menu, 'Фото или видео');
      await expect(command).toBeVisible();
      await test.step('1. Нажать «Фото или видео».', async () => {
        await picker.verifyAndCancel(command, title => {
          // Ожидание 1: После шага 1 открылось системное окно выбора файла с компьютера.
          expect(title).toMatch(/^Open Files?$/);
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
