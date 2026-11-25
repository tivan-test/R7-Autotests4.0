// Источник: Ввод ручных tests, строка c90eadab-43b8-4b31-bcda-3bf9618ec1a6
// Редакция: 4b4066bb405514525cfff4a7f3c7c13851a749bd2155a2153d4f097907095a25
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';

test('RG-0264 Заполнить описание группы до 220 символов', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await expect(f.description).toHaveValue('');
    await test.step('1. Вставить в пустое поле «Описание группы (опционально)» 220 букв «А».', async () => {
      const text = 'А'.repeat(220);
      await page.context().grantPermissions(['clipboard-read','clipboard-write'], { origin: new URL(page.url()).origin });
      await page.evaluate(value => navigator.clipboard.writeText(value), text);
      await f.description.press('ControlOrMeta+V');
      // Ожидание 1: После шага 1 счётчик показывает «220 / 220».
      await expect(f.description).toHaveValue(text);
      await expect(f.counter).toHaveText('220');
      await expect(f.form.getByText(/^220\s*\/\s*220$/)).toBeVisible();
    });
  });
});
