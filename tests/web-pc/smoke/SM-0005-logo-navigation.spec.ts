// Источник: Ввод ручных tests, строка 6434dda9-2c4f-495b-a205-92d9ad225a47
import { test, expect } from '@playwright/test';

test('SM-0005 Переход по логотипу', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/chats');

  await test.step('1. Нажать «Звонки» в боковом меню.', async () => {
    const calls = page.getByTestId('sidebar-calls-link');
    await expect(calls).toHaveAttribute('data-route', '/calls');
    await calls.click();
    await expect(page).toHaveURL(url => url.pathname === '/calls');
  });

  await test.step('2. Нажать логотип «Р7-КОМАНДА» в верхней панели.', async () => {
    // Техдолг: .header-logo[href="/"]; проверен: уникален и работает; CSS зависит от верстки, нужен testid логотипа.
    const logo = page.locator('.header-logo[href="/"]');
    await expect(logo).toHaveCount(1);
    await logo.click();
    // Ожидание 1: После шага 2 открыт раздел «Чаты».
    await expect(page).toHaveURL(url => url.pathname === '/chats');
    await expect(page.getByText('Выберите чат для начала общения!', { exact: true })).toBeVisible();
  });

  await test.step('3. Нажать «Контакты» в боковом меню.', async () => {
    const contacts = page.getByTestId('sidebar-contacts-link');
    await expect(contacts).toHaveAttribute('data-route', '/contacts');
    await contacts.click();
    await expect(page).toHaveURL(url => url.pathname === '/contacts');
  });

  await test.step('4. Нажать логотип «Р7-КОМАНДА» в верхней панели.', async () => {
    // Техдолг: .header-logo[href="/"]; проверен: уникален и работает; CSS зависит от верстки, нужен testid логотипа.
    const logo = page.locator('.header-logo[href="/"]');
    await expect(logo).toHaveCount(1);
    await logo.click();
    // Ожидание 2: После шага 4 открыт раздел «Чаты».
    await expect(page).toHaveURL(url => url.pathname === '/chats');
    await expect(page.getByText('Выберите чат для начала общения!', { exact: true })).toBeVisible();
  });
});
