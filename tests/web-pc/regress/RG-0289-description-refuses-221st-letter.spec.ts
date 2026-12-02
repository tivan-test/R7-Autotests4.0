// Источник: Ввод ручных tests, строка f411e06d-e3b6-4bbd-adc4-be44e2cd6e4b
// Редакция: 5a4b7c356c5a5d7d164e9b3fb846fbf63da8fa8a1e788657cf66f94dd3116ba1
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';


test('RG-0289 Попытаться добавить ещё один символ к описанию из 220 символов', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page,testInfo, async f => {
    await f.description.fill('А'.repeat(220)); await expect(f.description).toHaveValue('А'.repeat(220));
    await expect(f.counter).toHaveText('220');
      await expect(f.form.getByText(/^220\s*\/\s*220$/)).toBeVisible();
    await test.step('1. В конец описания дописать букву «Б».', async () => {
      await f.description.press('End'); await f.description.pressSequentially('Б');
      // Ожидание 1: После шага 1 буква «Б» не добавилась, счётчик остался «220 / 220».
      await expect(f.counter).toHaveText('220');
      await expect(f.form.getByText(/^220\s*\/\s*220$/)).toBeVisible();
      await expect(f.description).toHaveValue('А'.repeat(220));
    });
  });
});
