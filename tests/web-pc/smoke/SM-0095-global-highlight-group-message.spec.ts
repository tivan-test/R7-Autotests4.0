// Источник: Ввод ручных tests, строка 5d059920-a9b7-47de-bf72-47454636a171
// Редакция: b09ae32cc473edabdd24d02bbf096eaa81d685e5d9043815b1c9298cc2f7dda8
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText, chatMessage } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';

test('SM-0095 Найти групповое сообщение через общий поиск', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const text = 'TEST_' + crypto.randomUUID();
    await sendGroupText(peer, text);
    await expect(chatMessage(page,text)).toBeVisible();
    await page.goto('/chats');
    await test.step('1. П1 в общей строке поиска раздела «Чаты» ввести текст этого сообщения.', async () => {
      await page.getByTestId('users-search-input').fill(text);
      // Ожидание 1: После шага 1 сообщение появляется в результатах «Сообщения», совпавший текст выделен.
      const results = page.getByTestId('search-result-messages');
      await expect(results.getByTestId('search-result-title')).toHaveText('Сообщения');
      const row = results.getByRole('listitem').filter({ has: page.getByTestId('contact-header-name-search-item').filter({ hasText: name }) })
        .filter({ has: page.getByTestId('message-preview-search-item').filter({ hasText: text }) });
      const preview = row.getByTestId('message-preview-search-item');
      // Техдолг: .text--search; проверен: уникален и работает; выделенное совпадение из global-search-ui.json.
      const mark = preview.locator('.text--search');
      await expect(mark).toBeVisible();
      await expect(mark).toHaveText(text);
    });
  });
});
