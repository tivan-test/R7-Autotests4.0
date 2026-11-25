// Источник: Ввод ручных tests, строка 15cd3060-7169-4b12-a534-a44e1386b095
// Редакция: 45934d80b850ab0c480351ce527d15ca7388331023238437f74f84606a6aa552
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0070 Закрыть выбор аудиофайла без вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const socket=observeMessageCount(page);
  const chat = await openPeerChat(page);
  await expect.poll(socket.live).toBe(true);
  const initialSent=socket.sent();
  await assertClosedMenus(chat);
  await expectEmptyDraft(chat);
  const original = await readHistory(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const option = await test.step('Предусловие. В пустом черновике чата П1 с П2 выбрать команду «Аудиофайл».', async () => {
      const menu = await openAttachmentMenu(chat);
      const command = menuOptionIn(menu, 'Аудиофайл');
      await expect(command).toBeVisible();
      return command;
    });
    await test.step('1. В системном окне нажать «Отмена», оставив выбор файла пустым.', async () => {
      await cancelBrowserChooser(page, option);
      // Ожидание 1: После шага 1 снова виден чат с П2. Поле ввода пустое, превью вложения и нового сообщения в переписке нет.
      await expect(chat.history).toBeVisible();
      await assertSameChat(chat);
      await expectEmptyDraft(chat);
      await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(original.at(-1));
      expect(socket.sent()).toBe(initialSent);
    });
  });
});
