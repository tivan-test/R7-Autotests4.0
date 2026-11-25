// Источник: Ввод ручных tests, строка 2f936044-90a7-44cb-91a2-e98a3fb92043
// Редакция: 745410f1e6aa14fde7c15550417d813e51234561872f47270839ecb7685986a2
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0217 Открыть раздел «Ссылки» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const item = panel.getByTestId('action-button-open-link');
  await expect(item.getByText('Ссылки', { exact: true })).toBeVisible();
  await expect(item, 'Для этого сценария нужен пустой раздел «Ссылки» в Избранном П1').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Ссылки» в панели «Информация».', async () => {
    await item.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Ссылки». В нём отображается «Общих ссылок пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Ссылки');
    await expect(details.getByText('Общих ссылок пока нет', { exact: true })).toBeVisible();
  });
});
