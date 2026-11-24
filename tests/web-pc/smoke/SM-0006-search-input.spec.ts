// Источник: Ввод ручных tests, строка 24bcd3bb-b4cc-4cf7-8a87-d9d8e087a6f7
import { test, expect } from '@playwright/test';

test('SM-0006 Ввод в поиск', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/');
  const search = page.getByTestId('users-search-input');

  await test.step('1. Нажать поле «Поиск» в верхней панели.', async () => {
    await expect(search).toHaveCount(1);
    await expect(search).toBeVisible();
    await search.click();
    await expect(search).toBeFocused();
  });

  await test.step('2. Ввести «TEST_поиск».', async () => {
    await search.fill('TEST_поиск');
    // Ожидание 1: После шага 2 в поле «Поиск» отображается «TEST_поиск».
    await expect(search).toHaveValue('TEST_поиск');
  });

  await test.step('3. Очистить введённый текст.', async () => {
    await search.clear();
    // Ожидание 2: После шага 3 поле пустое, отображается подсказка «Поиск».
    await expect(search).toHaveValue('');
    await expect(search).toBeVisible();
    await expect(search).toHaveAttribute('placeholder', 'Поиск');
  });
});
