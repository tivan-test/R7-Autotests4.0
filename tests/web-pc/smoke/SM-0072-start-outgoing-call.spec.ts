// Источник: Ввод ручных tests, строка 742eef6a-ab3e-4da1-8e55-217d29860133
// Редакция: 2f321c40d07d9d2eb79507ddeebd044500fa78018379e3d8ae92de4c64761569
import { expect, test } from '@playwright/test';
import { withPersonalCall } from '../fixtures/calls-and-stickers/call';

test('SM-0072 П1 начинает исходящий вызов П2', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPersonalCall(browser, page, testInfo, async call => {
    await test.step('1. Нажать значок телефонной трубки справа в заголовке чата.', async () => {
      await call.dial();
      // Ожидание 1: После шага 1 П1 видит исходящий вызов выбранному П2.
      await expect(call.outgoing).toBeVisible({ timeout: 15_000 });
      await call.ringing();
    });
  });
});
