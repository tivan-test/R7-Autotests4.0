// Источник: Ввод ручных tests, строка aa78bfc6-5c55-4ea4-80bc-d688b3c7ba14
// Редакция: 003c431b1d6767b24ba110731014f2eabc24a8162c2361349df00f79ce2c2ff2
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0216 Открыть раздел «Документы» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const item = panel.getByTestId('action-button-open-r7-documents');
  await expect(item.getByText('Документы', { exact: true })).toBeVisible();
  await expect(item, 'Для этого сценария нужен пустой раздел «Документы» в Избранном П1').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Документы» в панели «Информация».', async () => {
    await item.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Документы». В нём отображается «Общих документов пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Документы');
    await expect(details.getByText('Общих документов пока нет', { exact: true })).toBeVisible();
  });
});
