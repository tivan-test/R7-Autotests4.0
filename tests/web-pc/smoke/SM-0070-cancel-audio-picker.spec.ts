// Источник: Ввод ручных tests, строка 15cd3060-7169-4b12-a534-a44e1386b095
// Редакция: 45934d80b850ab0c480351ce527d15ca7388331023238437f74f84606a6aa552
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

// eslint-disable-next-line playwright/no-skipped-test -- Поле выбора файла наблюдается через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Проверка системного выбора в Runner требует браузер Chromium');

test('SM-0070 Закрыть выбор аудиофайла без вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL, channel }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, channel, testInfo }, async (product, picker) => {
    const socket = observeMessageCount(product);
    const chat = await openPeerChat(product);
    await withTestCleanup({ page: product, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
      await expect.poll(socket.live).toBe(true);
      const initialSent = socket.sent();
      await assertClosedMenus(chat);
      await expectEmptyDraft(chat);
      const original = await readHistory(chat);
      const option = await test.step('Предусловие. В пустом черновике чата П1 с П2 найти команду «Аудиофайл».', async () => {
        const menu = await openAttachmentMenu(chat);
        const command = menuOptionIn(menu, 'Аудиофайл');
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
        await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(original.at(-1));
        expect(socket.sent()).toBe(initialSent);
      }));
    });
  });
});
