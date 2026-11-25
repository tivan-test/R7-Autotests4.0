// Источник: Ввод ручных tests, строка dcc1f87e-e606-4659-adfa-f1dcfd306cdf
// Редакция: afc64e28a70b2767e6ab0baf26d983c792d1064a11608c8bbfb1ca1c9bf9bfb8
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0060 Закрыть выбор совместного документа без вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await expectEmptyDraft(chat);
  const original = await readHistory(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const option = await test.step('Предусловие. В пустом черновике чата П1 с П2 выбрать команду «Загрузить документ с устройства».', async () => {
      const menu = await openFileMenu(chat);
      const command = menuOptionIn(menu, 'Загрузить документ с устройства');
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
