// Источник: Ввод ручных tests, строка b51e593b-fb61-42d2-9afa-cb9255d3650b
import { test, expect } from '@playwright/test';

test('SM-0004 Боковое меню', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/chats');
  const toggle = page.locator('#sidebar-button-container');
  // Техдолг: #sidebar; проверен: уникален и работает; ID может измениться, нужен testid контейнера бокового меню.
  const sidebar = page.locator('#sidebar');
  await expect(toggle).toHaveCount(1);
  await expect(sidebar).toHaveCount(1);
  await expect(sidebar).toBeVisible();

  try {
    await test.step('1. Нажать кнопку сворачивания бокового меню в левом верхнем углу.', async () => {
      await toggle.click();
      // Ожидание 1: После шага 1 боковое меню скрыто.
      await expect(sidebar).toBeHidden();
    });

    await test.step('2. Нажать эту кнопку повторно.', async () => {
      await toggle.click();
      // Ожидание 2: После шага 2 боковое меню отображается; видны пункты «Чаты», «Звонки», «Контакты».
      await expect(sidebar).toBeVisible();
      await expect(sidebar.getByTestId('sidebar-chats-title')).toBeVisible();
      await expect(sidebar.getByTestId('sidebar-chats-title')).toHaveText('Чаты');
      await expect(sidebar.getByTestId('sidebar-calls-title')).toBeVisible();
      await expect(sidebar.getByTestId('sidebar-calls-title')).toHaveText('Звонки');
      await expect(sidebar.getByTestId('sidebar-contacts-title')).toBeVisible();
      await expect(sidebar.getByTestId('sidebar-contacts-title')).toHaveText('Контакты');
    });
  } finally {
    if (!(await sidebar.isVisible())) await toggle.click();
    await expect(sidebar).toBeVisible();
  }
});
