// Источник: Ввод ручных tests, строка 3eec37aa-b40c-4e63-86de-116134689d28
// Редакция: 9b59b8130fcba9ca3741ea5d753b45c72c2a90e10832f0cce5a760d67cd44fc2
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('SM-0127 Увидеть URL как ссылку в сообщении', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async () => {
    const url = new URL('/contacts', page.url()).href;
    const text = 'TEST_' + crypto.randomUUID() + ' ' + url;
    await test.step('1. П1 отправить сообщение с префиксом TEST_ и ссылкой на раздел «Контакты» этого тестового стенда.', async () => {
      await sendGroupText(page, text);
      // Ожидание 1: После шага 1 URL отображается в сообщении как ссылка.
      const link = groupMessage(page, text).content.getByRole('link', { name: url, exact: true });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', url);
    });
  });
});
