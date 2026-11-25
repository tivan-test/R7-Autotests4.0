// Источник: Ввод ручных tests, строка fa754759-4d33-4ca3-8416-3d1bc4a7cf18
// Редакция: d8affb58eb0a1f992653a1b659d8a352469e25c7f6f7d8398ada06912884619a
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0061 Закрыть выбор фото или видео без вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await expectEmptyDraft(chat);
  const original = await readHistory(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const option = await test.step('Предусловие. В пустом черновике чата П1 с П2 выбрать команду «Фото или видео».', async () => {
      const menu = await openAttachmentMenu(chat);
      const command = menuOptionIn(menu, 'Фото или видео');
      await expect(command).toBeVisible();
      return command;
    });
    await test.step('1. В системном окне нажать «Отмена», оставив выбор файла пустым.', async () => {
      await cancelBrowserChooser(page, option);
      // Ожидание 1: После шага 1 снова виден чат с П2. Поле ввода пустое, превью вложения и нового сообщения в переписке нет.
      await expect(chat.history).toBeVisible();
      await assertSameChat(chat);
      await expectEmptyDraft(chat);
      await expect.poll(() => messageIds(chat)).toEqual(original);
    });
  });
});
