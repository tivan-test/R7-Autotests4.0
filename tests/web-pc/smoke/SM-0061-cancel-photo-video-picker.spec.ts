// Источник: Ввод ручных tests, строка fa754759-4d33-4ca3-8416-3d1bc4a7cf18
// Редакция: d8affb58eb0a1f992653a1b659d8a352469e25c7f6f7d8398ada06912884619a
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, historyTail, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withNativeFilePicker } from '../fixtures/native-file-picker';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';

// eslint-disable-next-line playwright/no-skipped-test -- Поле выбора файла наблюдается через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Проверка системного выбора в Runner требует браузер Chromium');

test('SM-0061 Закрыть выбор фото или видео без вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL, channel }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, channel, testInfo }, async (product, picker) => {
    const socket = observeMessageCount(product);
    const chat = await openPeerChat(product);
    await withTestCleanup({ page: product, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
      await expect.poll(socket.live).toBe(true);
      await assertClosedMenus(chat);
      await expectEmptyDraft(chat);
      const original = await readHistory(chat);
      const initialSent = socket.sent();
      const option = await test.step('Предусловие. В пустом черновике чата П1 с П2 найти команду «Фото или видео».', async () => {
        const menu = await openAttachmentMenu(chat);
        const command = menuOptionIn(menu, 'Фото или видео');
        await expect(command).toBeVisible();
        return command;
      });
      await picker.verifyAndCancel(option, title => {
        expect(title).toMatch(/^Open Files?$/);
      }, cancel => test.step('1. В системном окне нажать «Отмена», оставив выбор файла пустым.', async () => {
        await cancel();
        // Ожидание 1: После шага 1 снова виден чат с П2. Поле ввода пустое, превью вложения и нового сообщения в переписке нет.
        await expect(chat.history).toBeVisible();
        await assertSameChat(chat);
        await expectEmptyDraft(chat);
        await expect.poll(async () => historyTail(await messageIds(chat), original.length)).toEqual(original);
        expect(socket.sent()).toBe(initialSent);
      }));
    });
  });
});
