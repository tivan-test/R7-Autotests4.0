// Источник: Ввод ручных tests, строка 998ae618-c1fb-4185-ab4b-cb599bcbef29
// Редакция: 4fda011cdf7d825dde8b613816b4b949ecc069aa69db5dcf843d604d3847d4f2
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0062 Открыть выбор совместного документа с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const menu = await openFileMenu(chat);
    const command = menuOptionIn(menu, 'Загрузить документ с устройства');
    await expect(command).toBeVisible();
    await test.step('1. Нажать «Загрузить документ с устройства».', async () => {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), cancelBrowserChooser(page, command)]);
      // Ожидание 1: После шага 1 открылось системное окно выбора файла с компьютера.
      expect(picker.page()).toBe(page);
      expect(await picker.element().getAttribute('type')).toBe('file');
    });
    await test.step('Постусловие. После подтверждённой браузером отмены вернуться в исходный чат.', async () => {
      await dismissOpenMenus(chat);
      await assertClosedMenus(chat);
      await assertSameChat(chat);
    });
  });
});
