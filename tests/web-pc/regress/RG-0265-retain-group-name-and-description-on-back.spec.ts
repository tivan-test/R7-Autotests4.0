// Источник: Ввод ручных tests, строка ab795f16-5797-4819-bba6-18e096e766f2
// Редакция: 8fa8fa5dceecbb164b0135c60aaa92e2bbe3342bf07617e5e58fd85a6978936a
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';

test('RG-0265 Сохранить введённые реквизиты при возврате в мастер', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.name.fill('TEST_Возврат');
    await f.description.fill('TEST_Описание');
    await f.next.click();
    await test.step('1. Нажать «Назад».', async () => {
      await f.back.click();
      // Ожидание 1: После шага 1 в полях первого экрана остались «TEST_Возврат» и «TEST_Описание».
      await expect(f.name).toHaveValue('TEST_Возврат');
      await expect(f.description).toHaveValue('TEST_Описание');
    });
  });
});
