// Источник: Ввод ручных tests, строка 0c708be1-fb00-4e9d-9979-d6a7066583ae
// Редакция: bc94a9de284435a317e73e3ceccd321b3667ba63eca1e9307144cc4e0b1926e4
import { expect, test } from '@playwright/test';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { groupResult } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';

test('SM-0097 Открытие группы из результатов общего поиска', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await page.goto('/chats');
    await page.getByTestId('users-search-input').fill(name);
    const result = groupResult(page, name);
    await expect(result).toBeVisible();
    await test.step('1. В результатах среди групп нажать строку с нужным названием.', async () => {
      await result.click();
      // Ожидание 1: После шага 1 открылась история выбранной группы. В её заголовке указано то же название.
      await expect(chatHeader(page)).toHaveText(name);
      await expect(page.getByTestId('messages-list')).toBeVisible();
    });
  });
});
