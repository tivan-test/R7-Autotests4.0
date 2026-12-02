// Источник: Ввод ручных tests, строка 117581c4-5172-4bf2-8997-2ba7397f45c5
// Редакция: e951a1fb462f6899307beda49f7888a5cc173e189bb93af1dbd9cd9b48389b87
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { foundGroupMessage } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0106 Очистка запроса в поиске по группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (_peer, name) => {
    const search = await foundGroupMessage(page, name);
    await test.step('1. В строке поиска нажать крестик очистки запроса.', async () => {
      await page.getByTestId('chat-message-search-clear-button').click();
      // Ожидание 1: После шага 1 поле поиска пустое. Ранее найденная строка TEST_Метка исчезла из результатов.
      await expect(search.input).toHaveValue('');
      await expect(search.result).toBeHidden();
    });
  });
});
