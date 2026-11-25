// Источник: Ввод ручных tests, строка be7dd052-84ce-4b4c-bb10-823d88473ae7
// Редакция: ba8e1868b963c50f2d5ac4629b995862a987b351786e71feaba3b5dcaeb880bd
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0215 Открыть раздел «Видеофайлы» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const item = panel.getByTestId('action-button-open-videos');
  await expect(item.getByText('Видеофайлы', { exact: true })).toBeVisible();
  await expect(item, 'Для этого сценария нужен пустой раздел «Видеофайлы» в Избранном П1').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Видеофайлы» в панели «Информация».', async () => {
    await item.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Видеофайлы». В нём отображается «Общих видеофайлов пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Видеофайлы');
    await expect(details.getByText('Общих видеофайлов пока нет', { exact: true })).toBeVisible();
  });
});
