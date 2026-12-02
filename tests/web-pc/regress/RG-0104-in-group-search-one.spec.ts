// Источник: Ввод ручных tests, строка 94efaea6-67da-48e0-aea4-1b3df5d009a5
// Редакция: 76a5fe768a2ea9dc7b5c28ff4de4ab037e0d1a06c76123f9f75dd26cc4317134
import { expect, test } from '@playwright/test';
import { withTestGroup, messageSearch } from '../fixtures/group-notifications/group-management';
import { sendGroupText, chatMessage } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';

test('RG-0104 Поиск сообщения группы по полному тексту', {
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
    await test.step('2. Ввести TEST_Поиск_один и выполнить поиск.', async () => {
      await search.search('TEST_Поиск_один');
      // Ожидание 1: После шага 2 в результатах поиска по этой группе одна строка с текстом TEST_Поиск_один.
      await expect(search.rows).toHaveCount(1);
      await expect(search.rows.getByText('TEST_Поиск_один', { exact: true })).toBeVisible();
    });
  });
});
