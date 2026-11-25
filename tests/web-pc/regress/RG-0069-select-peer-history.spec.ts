// Источник: Ввод ручных tests, строка 8b29875d-ca61-4f13-b1ce-97931a13ce9b
// Редакция: f83a092f8c8ab8fb227076dd706732cb0910e972ff1dde9282182ffc20dc6370
import { expect, test } from '@playwright/test';
import { withSelectedHistory } from '../fixtures/conferences/history';

test('RG-0069 П1 выбирает историю звонка с П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSelectedHistory(browser, page, testInfo, async (ui, time) => {
    await expect(ui.timestamp).toHaveText(time);
    await test.step('1. Отметить строку истории П2.', async () => {
      await ui.check.click();
      // Ожидание 1: После шага 1 рядом со строкой П2 появилась галочка, над списком доступна кнопка с корзиной.
      await expect.poll(ui.checked).toBe(true);
      await expect(ui.trash).toBeVisible();
    });
  });
});
