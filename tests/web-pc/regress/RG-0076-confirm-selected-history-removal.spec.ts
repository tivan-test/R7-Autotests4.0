// Источник: Ввод ручных tests, строка 197f8409-6516-4dd6-aeae-7f0cac94f55b
// Редакция: 96d58f68f99a99f2189afae760d50bf716e712403ed09455613a3642deb4c61f
import { expect, test } from '@playwright/test';
import { withHistoryCall } from '../fixtures/call-history/owned-history-call';

test('RG-0076 Корзина открывает подтверждение удаления истории', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withHistoryCall(browser, page, testInfo, 1, false, async (history, time, verifyNewEntry) => {
    await history.open();
    await expect(history.timestamp).toHaveText(time);
    await verifyNewEntry();
    await history.selectPeer();
    await test.step('1. Нажать значок корзины над списком.', async () => {
      await history.trash.click();
      // Ожидание 1: После шага 1 появилось окно «Удалить всю историю звонков в выбранном чате?» с кнопками «Отменить» и «Удалить».
      await expect(history.confirm).toBeVisible();
      await expect(history.cancel).toBeVisible();
      await expect(history.remove).toBeVisible();
    });
    await test.step('Постусловие. Закрыть окно кнопкой «Отменить».', async () => {
      await history.cancel.click();
      await expect(history.confirm).toBeHidden();
      await expect(history.peer).toBeVisible();
    });
  });
});
