// Источник: Ввод ручных tests, строка 179d3336-a814-4b43-b39c-6358ffbabf11
// Редакция: 47ab6b950ebc270fe6591ec84d3862a068f86ec0242c1769c1adcac371bec543
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0064 Открыть выбор файла с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const menu = await openAttachmentMenu(chat);
    const command = menuOptionIn(menu, 'Файл');
    await expect(command).toBeVisible();
    await test.step('1. Нажать «Файл».', async () => {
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
