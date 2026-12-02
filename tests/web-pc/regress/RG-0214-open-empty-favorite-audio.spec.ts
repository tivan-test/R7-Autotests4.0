// Источник: Ввод ручных tests, строка 146cd6f4-1a8f-43e6-88c2-8451afd86f7a
// Редакция: d2a4c695856717379b4f50843cdf832aec0540480be887359d9b3ba50c25b022
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0214 Открыть раздел «Аудиофайлы» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const button = panel.getByTestId('action-button-open-audios');
  await expect(button.getByText('Аудиофайлы', { exact: true })).toBeVisible();
  await expect(button, 'Для UUID 146cd6f4-1a8f-43e6-88c2-8451afd86f7a нужен П1 с пустым разделом «Аудиофайлы» до начала проверки.').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Аудиофайлы» в панели «Информация».', async () => {
    await button.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Аудиофайлы». В нём отображается «Общих аудиофайлов пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Аудиофайлы');
    await expect(details.getByText('Общих аудиофайлов пока нет', { exact: true })).toBeVisible();
  });
});
