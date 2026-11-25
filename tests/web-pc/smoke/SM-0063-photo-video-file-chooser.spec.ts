// Источник: Ввод ручных tests, строка 80606125-622f-46c4-9a4f-bff97b535495
// Редакция: 33f7d36868743a40f64a6559dcfb84c579c5f75418764890992b2fdae0351615
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0063 Открыть выбор фото или видео с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const menu = await openAttachmentMenu(chat);
    const command = menuOptionIn(menu, 'Фото или видео');
    await expect(command).toBeVisible();
    await test.step('1. Нажать «Фото или видео».', async () => {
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
