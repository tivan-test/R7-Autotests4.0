// Источник: Ввод ручных tests, строка ebafcf82-2a76-4ad5-95a5-2bf2e9bf9338
import { test, expect } from '@playwright/test';

test('SM-0007 Панель набора номера', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/');

  await test.step('1. Нажать значок телефонной клавиатуры справа от поля «Поиск».', async () => {
    // Техдолг: .js-dialer; проверен: уникален и работает; CSS может измениться, нужен testid кнопки набора номера.
    const dialer = page.locator('.js-dialer');
    await expect(dialer).toHaveCount(1);
    await expect(dialer).toBeVisible();
    await expect(dialer).not.toHaveClass(/header-dialer__button--disabled/);
    await dialer.click();

    // Ожидание 1: После шага 1 открыта панель с цифровыми кнопками и предложением ввести номер телефона.
    // Техдолг: .dialer-wrapper; проверен: уникален и работает; CSS может измениться, нужен testid панели набора номера.
    const panel = page.locator('.dialer-wrapper');
    await expect(panel).toHaveCount(1);
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Введите номер телефона', { exact: true })).toBeVisible();
    await expect(panel.getByText('1', { exact: true })).toBeVisible();
    await expect(panel.getByText('2', { exact: true })).toBeVisible();
    await expect(panel.getByText('3', { exact: true })).toBeVisible();
    await expect(panel.getByText('4', { exact: true })).toBeVisible();
    await expect(panel.getByText('5', { exact: true })).toBeVisible();
    await expect(panel.getByText('6', { exact: true })).toBeVisible();
    await expect(panel.getByText('7', { exact: true })).toBeVisible();
    await expect(panel.getByText('8', { exact: true })).toBeVisible();
    await expect(panel.getByText('9', { exact: true })).toBeVisible();
    await expect(panel.getByText('0', { exact: true })).toBeVisible();
  });
});
