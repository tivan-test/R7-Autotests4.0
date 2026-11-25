// Источник: Ввод ручных tests, строка 187d0161-058f-4cd9-85e7-89562930dc3d
// Редакция: 6920d9df769248432322c36cfe001b459c4510652107876e2293381f1458a4b8
import { expect, test } from '@playwright/test';
import { withHistoryCall } from '../fixtures/call-history/owned-history-call';

test('SM-0093 Исходящий звонок появляется в истории П1', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withHistoryCall(browser, page, testInfo, 1, false, async (history, time, verifyNewEntry) => {
    await test.step('1. На П1 открыть «Звонки» в боковом меню.', async () => {
      await history.open();
      // Ожидание 1: После шага 1 в списке видна запись с именем П2, пометкой «Исходящий звонок» и временем подготовленного вызова.
      await expect(history.peer).toBeVisible();
      await expect(history.timestamp).toHaveText(time);
      await expect(history.direction).toContainText(/(?:^|\s)Исходящий\s+звонок(?:$|[^а-яёa-z])/i);
      await verifyNewEntry();
    });
  });
});
