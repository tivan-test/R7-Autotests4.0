// Источник: Ввод ручных tests, строка a172c178-9085-490b-b1b8-0555375c0454
// Редакция: 6e32c06efb061e6648c9b862139ea52c69bb848d6fd70d367a884649ed70d232
import { expect, test } from '@playwright/test';
import { withHistoryCall } from '../fixtures/call-history/owned-history-call';

test('RG-0075 В списке истории звонков включается режим выбора', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withHistoryCall(browser, page, testInfo, 1, false, async (history, time, verifyNewEntry) => {
    await history.open();
    await expect(history.timestamp).toHaveText(time);
    await verifyNewEntry();
    await test.step('1. Нажать многоточие рядом с заголовком «Звонки».', async () => {
      await history.actions.click();
      await expect(history.select).toHaveText('Выбрать');
    });
    await test.step('2. Нажать «Выбрать».', async () => {
      await history.select.click();
      // Ожидание 1: После шага 2 у строк истории доступны отметки выбора.
      await expect(history.peer).toBeVisible();
      const count = await history.rows.count();
      await expect(history.boxes.filter({ visible: true })).toHaveCount(count);
      const checkbox = history.peerBox.getByRole('checkbox', { includeHidden: true });
      await expect(checkbox).toBeEnabled();
      await expect(checkbox).not.toBeChecked();
      await history.peerBox.click();
      await expect(checkbox).toBeChecked();
      await history.peerBox.click();
      await expect(checkbox).not.toBeChecked();
      await expect(history.trash).toBeVisible();
    });
  });
});
