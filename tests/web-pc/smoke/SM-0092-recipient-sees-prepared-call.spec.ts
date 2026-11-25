// Источник: Ввод ручных tests, строка edd4228f-25d8-4916-8b68-c68ba693da41
// Редакция: 77c21ee78016adf815114dad8e0180107eb88515ff4900dfee9d2a20aeee834c
import { expect, test } from '@playwright/test';
import { withHistoryCall } from '../fixtures/call-history/owned-history-call';

test('SM-0092 Запись о звонке П1 видна в истории П2', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withHistoryCall(browser, page, testInfo, 2, false, async (history, time, verifyNewEntry) => {
    await test.step('1. На П2 открыть «Звонки» в боковом меню.', async () => {
      await history.open();
      // Ожидание 1: После шага 1 в списке есть запись с именем П1 и временем именно этого вызова.
      await expect(history.peer).toBeVisible();
      await expect(history.timestamp).toHaveText(time);
      await verifyNewEntry();
    });
  });
});
