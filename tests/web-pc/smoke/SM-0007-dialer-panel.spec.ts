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
    // Техдолг: .dialer-wrapper; проверен: уникален и работает; CSS может измениться, нужен testid панели набора номера.
    const panel = page.locator('.dialer-wrapper');
    await expect(panel).toBeHidden();
    await dialer.click();

    // Ожидание 1: После шага 1 открыта панель с цифровыми кнопками и предложением ввести номер телефона.
    await expect(panel).toHaveCount(1);
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Введите номер телефона', { exact: true })).toBeVisible();
    // Техдолг: li.js-dialer-button; проверен: уникален и работает; вместе с точной подписью цифры, нужен testid цифровой кнопки.
    const buttons = panel.locator('li.js-dialer-button');
    const digitButtons = Array.from('0123456789', digit =>
      buttons.filter({ has: page.getByText(digit, { exact: true }) }));
    for (const [digit, button] of digitButtons.entries()) {
      await expect(button).toBeVisible();
      await expect(button.getByText(String(digit), { exact: true })).toBeVisible();
    }
    const distinctButtons = digitButtons.reduce((matched, button) => matched.or(button));
    await expect(distinctButtons).toHaveCount(10);
  });
});
