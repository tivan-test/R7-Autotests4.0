// Источник: Ввод ручных tests, строка 9dfffb4f-d512-430e-98f4-c22cddb122a1
// Редакция: eefb65d9b7435d0bb043a584513d97b0cd8a8ef86b000c608089911eef72be11
import { expect, test } from '@playwright/test';
import { withMood } from '../fixtures/profile-settings/profile';

test('RG-0116 Открыть окно настраиваемого статуса', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMood(page, testInfo, false, async f => {
    await test.step('1. Нажать отметку «онлайн» в меню аватара.', async () => {
      await f.online.click();
      // Ожидание 1: После шага 1 открыто окно «Настраиваемый статус».
      await expect(f.title).toBeVisible();
      await expect(f.status).toHaveText('Без статуса');
    });
  });
});
