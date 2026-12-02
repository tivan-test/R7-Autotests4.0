// Источник: Ввод ручных tests, строка 47621ced-93f7-4604-bceb-e56207b1282f
import { test, expect } from '@playwright/test';

test('SM-0002 Раздел «Звонки»', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/contacts');

  await test.step('1. Нажать «Чаты» в боковом меню.', async () => {
    const chats = page.getByTestId('sidebar-chats-link');
    await expect(chats).toHaveCount(1);
    await expect(chats).toHaveAttribute('data-route', '/chats');
    await chats.click();
    await expect(page).toHaveURL(url => url.pathname === '/chats');
  });

  await test.step('2. Нажать «Звонки» в боковом меню.', async () => {
    const calls = page.getByTestId('sidebar-calls-link');
    await expect(calls).toHaveCount(1);
    await expect(calls).toHaveAttribute('data-route', '/calls');
    await calls.click();

    // Ожидание 1: После шага 2 открыт раздел «Звонки»; отображается предложение выбрать контакт для просмотра истории звонков.
    await expect(page).toHaveURL(url => url.pathname === '/calls');
    const invitation = page.getByText('Выберите контакт для просмотра истории звонков', { exact: true });
    await expect(invitation).toHaveCount(1);
    await expect(invitation).toBeVisible();
  });
});
