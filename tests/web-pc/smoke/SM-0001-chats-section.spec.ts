// Источник: Ввод ручных tests, строка c18e4459-eef6-4bda-9a36-45f30e7ee27c
import { test, expect } from '@playwright/test';

test('SM-0001 Раздел «Чаты»', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/contacts');

  await test.step('1. Нажать «Звонки» в боковом меню.', async () => {
    const calls = page.getByTestId('sidebar-calls-link');
    await expect(calls).toHaveCount(1);
    await expect(calls).toHaveAttribute('data-route', '/calls');
    await calls.click();
    await expect(page).toHaveURL(url => url.pathname === '/calls');
  });

  await test.step('2. Нажать «Чаты» в боковом меню.', async () => {
    const chats = page.getByTestId('sidebar-chats-link');
    await expect(chats).toHaveCount(1);
    await expect(chats).toHaveAttribute('data-route', '/chats');
    await chats.click();

    // Ожидание 1: После шага 2 открыт раздел «Чаты» со списком чатов; в области переписки без выбранного чата отображается «Выберите чат для начала общения!».
    await expect(page).toHaveURL(url => url.pathname === '/chats');
    await expect(page.getByTestId('chats-list')).toHaveCount(1);
    await expect(page.getByTestId('chats-list')).toBeVisible();
    await expect(page.getByTestId('chat-main').getByText('Выберите чат для начала общения!', { exact: true })).toBeVisible();
  });
});
