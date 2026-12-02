// Источник: Ввод ручных tests, строка 07b49874-040d-426e-86f0-b5bf517e1fe6
// Редакция: e309ac1c340b1c49bf31788019b89eb85f354c1e1babe3f15ad8d4451c47e0f2
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0212 Открыть раздел «Фотографии» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const button = panel.getByTestId('action-button-open-images');
  await expect(button.getByText('Фотографии', { exact: true })).toBeVisible();
  await expect(button, 'Для UUID 07b49874-040d-426e-86f0-b5bf517e1fe6 нужен П1 с пустым разделом «Фотографии» до начала проверки.').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Фотографии» в панели «Информация».', async () => {
    await button.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Фотографии». В нём отображается «Общих фотографий пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Фотографии');
    await expect(details.getByText('Общих фотографий пока нет', { exact: true })).toBeVisible();
  });
});
