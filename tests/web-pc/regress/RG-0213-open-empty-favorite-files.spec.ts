// Источник: Ввод ручных tests, строка 669d9737-49e0-4b5e-a184-0e96e5f70d11
// Редакция: 184aa14c293594772c7a5f738a626f42c45f5b52e6c3fb238be399261a3cd19d
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0213 Открыть раздел «Файлы» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const button = panel.getByTestId('action-button-open-files');
  await expect(button.getByText('Файлы', { exact: true })).toBeVisible();
  await expect(button, 'Для UUID 669d9737-49e0-4b5e-a184-0e96e5f70d11 нужен П1 с пустым разделом «Файлы» до начала проверки.').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Файлы» в панели «Информация».', async () => {
    await button.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Файлы». В нём отображается «Общих файлов пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Файлы');
    await expect(details.getByText('Общих файлов пока нет', { exact: true })).toBeVisible();
  });
});
