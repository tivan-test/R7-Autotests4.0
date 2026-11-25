// Источник: Ввод ручных tests, строка 6f039912-4f72-40ca-966d-cb7ae8fd6f53
// Редакция: ac3ce40ad95ac64d9b68deb0df4a69506bec3bce915d84db58b639570508f568
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена в Firefox и WebKit недоступна через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Штатная отмена системного выбора в Runner требует CDP браузера Chromium');

test('SM-0065 Открыть выбор аудиофайла с устройства', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const menu = await openAttachmentMenu(chat);
    const command = menuOptionIn(menu, 'Аудиофайл');
    await expect(command).toBeVisible();
    await test.step('1. Нажать «Аудиофайл».', async () => {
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
