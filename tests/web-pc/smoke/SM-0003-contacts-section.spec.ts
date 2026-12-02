// Источник: Ввод ручных tests, строка 31aad843-ee62-4b00-a49a-a76d7c82103a
import { test, expect } from '@playwright/test';

test('SM-0003 Раздел «Контакты»', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/');

  await test.step('1. Нажать «Звонки» в боковом меню.', async () => {
    await page.getByTestId('sidebar-calls-link').click();
    await expect(page).toHaveURL(url => url.pathname === '/calls');
  });

  await test.step('2. Нажать «Контакты» в боковом меню.', async () => {
    await page.getByTestId('sidebar-contacts-link').click();

    // Ожидание 1: После шага 2 открыт раздел «Контакты» со списком доступных контактов; в области переписки без выбранного чата отображается предложение выбрать чат для общения.
    await expect(page).toHaveURL(url => url.pathname === '/contacts');
    // Техдолг: .contacts-list--address-book; проверен: уникален и работает; класс может измениться, нужен testid списка контактов раздела.
    const contacts = page.locator('.contacts-list--address-book');
    await expect(contacts).toHaveCount(1);
    await expect(contacts).toBeVisible();
    await expect(contacts.getByRole('listitem')).not.toHaveCount(0);
    await expect(page.getByTestId('chat-main').getByText('Выберите чат для начала общения!', { exact: true })).toBeVisible();
  });
});
