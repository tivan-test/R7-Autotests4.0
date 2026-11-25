// Источник: Ввод ручных tests, строка 66a0096d-9bca-4357-8bd0-d3a3ef3092bc
// Редакция: c65612cb9ef1a94c9c541312535e5807deb53f5d61256d7cb4e2ec25e52e5bed
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('SM-0120 Отправить сообщение в группу от П1', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async () => {
    const text = 'TEST_' + crypto.randomUUID();
    await test.step('1. П1 отправить уникальный текст с префиксом TEST_.', async () => {
      await sendGroupText(page, text);
      // Ожидание 1: После шага 1 текст появился в истории группы у отправителя.
      const message = groupMessage(page,text);
      await expect(message.content).toBeVisible();
      await message.assertText();
    });
  });
});
