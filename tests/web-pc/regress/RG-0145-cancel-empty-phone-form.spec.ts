// Источник: Ввод ручных tests, строка cf0de147-79a8-4ae8-96a2-752b3a7a464d
// Редакция: b0986c49fe39adffd915d3cb9afb10b0e2c9af8c8633afd6424720299d5ac104
import { expect, test } from '@playwright/test';
import { withMembers,openPhone,closePhone } from '../fixtures/selected-members/participants';

test('RG-0145 Выйти из формы номера без добавления участника', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMembers(page,testInfo,undefined,1,async (f,ui) => {
    await openPhone(ui);
    await test.step('1. Нажать «Отменить», оставив поля пустыми.', async () => {
      await closePhone(ui);
      // Ожидание 1: После шага 1 снова открыт выбор участников. Номер телефона и новый участник не появились.
      await expect(f.search).toBeEditable(); await expect(ui.count).toHaveText('0'); await expect(ui.chips).toHaveCount(0);
    });
  });
});
