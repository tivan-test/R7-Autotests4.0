// Источник: Ввод ручных tests, строка c30b7e8d-358b-47ec-843f-e77a3a7eee3c
import { test, expect, type Locator } from '@playwright/test';
import { openFavorites } from '../fixtures/favorites-and-menu';

async function edges(locator: Locator) {
  return locator.evaluate(element => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
}

test('SM-0035 Включить поиск внутри «Избранного»', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await test.step('Предусловие: открыт чат «Избранное», поиск закрыт.', async () => {
    await openFavorites(page);
    const panel = page.getByTestId('chat-info-panel');
    if (await panel.isVisible()) {
      await panel.getByTestId('action-button-close-info-panel').click();
    }
    await expect(panel).toBeHidden();
    await expect(page.getByTestId('chat-message-search-input')).toBeHidden();
  });

  await test.step('1. Нажать лупу справа в заголовке чата.', async () => {
    // Техдолг: #search-dialog-message-button; проверен: уникален и работает; риск: переименование ID обёртки; добавить: chat-message-search-toggle.
    const search = page.locator('#search-dialog-message-button').getByTestId('button-wrapper');
    await expect(search).toHaveCount(1);
    await expect(search).toBeVisible();
    await expect(search).toHaveAttribute('data-state', 'active');
    await search.click();
    // Ожидание 1: После шага 1 в верхнем поле «Поиск» появился значок календаря. Слева под надписью «Поиск сообщений в» указано «Избранное».
    const field = page.getByTestId('chat-message-search');
    const input = field.getByTestId('chat-message-search-input');
    const buttons = field.getByTestId('button-group');
    // Техдолг: .ui-kit-icon__calendar-blank-icon; проверен: уникален и работает; внутри группы кнопок поля требуется testid значка календаря.
    const calendar = buttons.getByRole('button').locator('.ui-kit-icon__calendar-blank-icon');
    await expect(field).toBeVisible();
    await expect(input).toBeVisible();
    await expect(input).toHaveAttribute('placeholder', 'Поиск');
    await expect(calendar).toBeVisible();

    // Техдолг: #searched-dialog-message; проверен: уникален и работает; в Selenium MessageSearchResults используется этот ID области результатов.
    const results = page.locator('#searched-dialog-message');
    const label = results.getByText('Поиск сообщений в', { exact: true });
    const scopeName = results.getByRole('heading', { name: 'Избранное', exact: true });
    await expect(results).toBeVisible();
    await expect(label).toBeVisible();
    await expect(scopeName).toBeVisible();

    await expect(async () => {
      const [fieldBox, inputBox, iconBox, labelBox, nameBox] = await Promise.all([
        edges(field), edges(input), edges(calendar), edges(label), edges(scopeName),
      ]);
      expect(iconBox.left).toBeGreaterThanOrEqual(fieldBox.left);
      expect(iconBox.right).toBeLessThanOrEqual(fieldBox.right);
      expect(iconBox.top).toBeGreaterThanOrEqual(fieldBox.top);
      expect(iconBox.bottom).toBeLessThanOrEqual(fieldBox.bottom);
      expect(iconBox.top).toBeGreaterThanOrEqual(inputBox.top);
      expect(iconBox.bottom).toBeLessThanOrEqual(inputBox.bottom);
      expect(nameBox.top).toBeGreaterThanOrEqual(labelBox.bottom);
      expect(nameBox.left).toBeLessThan(labelBox.right);
      expect(nameBox.right).toBeGreaterThan(labelBox.left);
    }).toPass({ timeout: 5_000 });
  });
});
