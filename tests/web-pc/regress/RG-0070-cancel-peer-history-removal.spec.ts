// Источник: Ввод ручных tests, строка 40c4120b-bfe9-4b81-bb96-8c827d8275b4
// Редакция: 74f78af302c6e8c50bf485c1afd96a76e39e4118eb8048645e306895c1a3994b
import { expect, test } from '@playwright/test';
import { withSelectedHistory } from '../fixtures/conferences/history';

test('RG-0070 П1 отменяет удаление истории П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSelectedHistory(browser, page, testInfo, async (ui, time) => {
    await expect(ui.timestamp).toHaveText(time);
    await test.step('Предусловие. Открыть подтверждение для выбранной тестовой истории П2.', async () => {
      await ui.check.click();
      await expect.poll(ui.checked).toBe(true);
      await ui.trash.click();
      await expect(ui.modal).toBeVisible();
      await expect(ui.modal).toContainText('историю звонков');
      await expect(ui.cancel).toHaveText(/^Отменить$/i);
    });
    await test.step('1. Нажать «Отменить».', async () => {
      await ui.cancel.click();
      // Ожидание 1: После шага 1 окно закрыто, в списке остались П2 и прежнее время вызова.
      await expect(ui.modal).toBeHidden();
      await expect(ui.entry).toBeVisible();
      await expect(ui.timestamp).toHaveText(time);
    });
  });
});
