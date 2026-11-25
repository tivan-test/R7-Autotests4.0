// Источник: Ввод ручных tests, строка ef224d46-4d31-4e53-ba8a-0cab17ca9212
// Редакция: 59565ee90eb8a52b08bfc4eae9cf1c7da4e20c8bec52e5e24be8c50ced063ad6
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withTestGroup, messageSearch } from '../fixtures/group-notifications/group-management';
import { sendGroupText, chatMessage } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';

test('RG-0105 Поиск двух сообщений группы по общей части текста', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await sendGroupText(page, 'TEST_Поиск_один');
    await sendGroupText(peer, 'TEST_Поиск_два');
    await expect(chatMessage(page,'TEST_Поиск_два')).toBeVisible();
    const search = messageSearch(page);
    await test.step('1. Нажать лупу в заголовке группы.', async () => {
      await search.open.click();
      await expect(search.input).toBeVisible();
    });
    await test.step('2. Ввести TEST_Поиск_ и выполнить поиск.', async () => {
      await search.search('TEST_Поиск_');
      // Ожидание 1: После шага 2 найдены ровно два сообщения. В результатах видны TEST_Поиск_один от П1 и TEST_Поиск_два от П2.
      await expect(search.rows).toHaveCount(2);
      for (const [name, text] of [[participantName(1), 'TEST_Поиск_один'], [participantName(2), 'TEST_Поиск_два']]) {
        const result = search.rows.filter({ has: page.getByRole('heading', { name, exact: true }) });
        await expect(result.getByText(text, { exact: true })).toBeVisible();
      }
    });
  });
});
