// Источник: Ввод ручных tests, строка 0976769b-3dee-4765-aa3d-550d58054c64
// Редакция: a10c55cb366172e8b7ea1b8b547c36f1d135f40286f8bca2f46698343b49c60b
import { expect, test } from '@playwright/test';
import { openReadyFavorites } from '../fixtures/saved-messages/owned-favorite-note';

test('RG-0207 Открыть календарь периода поиска в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const main = await openReadyFavorites(page);
  // Техдолг: #search-dialog-message-button; проверен: уникален и работает; переключатель поиска по Избранному.
  await main.locator('#search-dialog-message-button').click();
  const search = page.getByTestId('chat-message-search-wrapper');
  await expect(search).toBeVisible();
  await test.step('1. Нажать значок календаря в строке поиска.', async () => {
    // Техдолг: .ui-kit-icon__calendar-blank-icon; проверен: уникален и работает; календарь внутри панели поиска.
    await search.getByRole('button').filter({ has: page.locator('.ui-kit-icon__calendar-blank-icon') }).click();
    // Ожидание 1: После шага 1 открыт календарь с полями «Дата начала» и «Дата окончания», кнопками «Отмена» и «Применить».
    const modal = page.getByTestId('modal');
    for (const label of ['Дата начала', 'Дата окончания']) await expect(modal.getByTestId('date-field').filter({ hasText: label })).toBeVisible();
    for (const label of ['Отмена', 'Применить']) await expect(modal.getByRole('button', { name: label, exact: true })).toBeVisible();
  });
});
