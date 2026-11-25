// Источник: Ввод ручных tests, строка 5d8e8479-fd58-42e3-a917-2dc2564b6350
// Редакция: ee4e3d18541b390573c04f0e5478cbf3a1f94189ecea9b3fdd8dbf02e9c47280
import { expect, test } from '@playwright/test';
import { withPersonalCall } from '../fixtures/calls-and-stickers/call';

test('SM-0073 П1 завершает исходящий вызов до ответа', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPersonalCall(browser, page, testInfo, async call => {
    await test.step('Предусловие. П1 звонит П2, оба видят ожидающий ответа вызов.', async () => {
      await call.dial();
      await call.ringing();
    });
    await test.step('1. Нажать кнопку завершения вызова.', async () => {
      await call.hangup.click();
      // Ожидание 1: После шага 1 исходящий вызов П2 завершён.
      await expect(call.outgoing).toBeHidden();
      await expect(call.peer.modal).toBeHidden();
      await expect(call.start).toHaveAttribute('data-spika-title', /^Начать звонок(?: без модерации)?$/i);
    });
  });
});
