// Источник: Ввод ручных tests, строка 038d259d-ec2a-4997-a0b0-6c509c418065
// Редакция: 5b17b92d4bcd731225c9218514c6f9a06dbdfa682c1a68ce7689f23e31ee3cfc
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';


test('RG-0290 Удалить символ из полного описания группы и увидеть счётчик 219', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page,testInfo, async f => {
    await f.description.fill('А'.repeat(220)); await expect(f.description).toHaveValue('А'.repeat(220));
    await expect(f.counter).toHaveText('220');
      await expect(f.form.getByText(/^220\s*\/\s*220$/)).toBeVisible();
    await test.step('1. Удалить последнюю букву из поля.', async () => {
      await f.description.press('End'); await f.description.press('Backspace');
      // Ожидание 1: После шага 1 счётчик показывает «219 / 220».
      await expect(f.counter).toHaveText('219');
      await expect(f.form.getByText(/^219\s*\/\s*220$/)).toBeVisible();
      await expect(f.description).toHaveValue('А'.repeat(219));
    });
  });
});
