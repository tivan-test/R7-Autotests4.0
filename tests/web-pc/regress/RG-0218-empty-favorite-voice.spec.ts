// Источник: Ввод ручных tests, строка cf8463d6-ad9b-406f-b3c0-92c41b1df45b
// Редакция: 58839fde23bfa39f55c8ec58b9b014ee17a50eac40613c4f870e0e1bf8abed44
import { expect, test } from '@playwright/test';
import { openFavorites, favoriteInformation } from '../fixtures/saved-messages/favorites';

test('RG-0218 Открыть раздел «Голосовые сообщения» в «Избранном»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await openFavorites(page);
  const panel = await favoriteInformation(page);
  const item = panel.getByTestId('action-button-open-voice-message');
  await expect(item.getByText('Голосовые сообщения', { exact: true })).toBeVisible();
  await expect(item, 'Для этого сценария нужен пустой раздел «Голосовые сообщения» в Избранном П1').toContainText(/(?:^|[^0-9])0(?:$|[^0-9])/);
  await test.step('1. Нажать «Голосовые сообщения» в панели «Информация».', async () => {
    await item.click();
    // Ожидание 1: После шага 1 справа открыт раздел «Голосовые сообщения». В нём отображается «Общих голосовых сообщений пока нет».
    const details = page.getByTestId('info-panel-details');
    await expect(details.getByTestId('info-panel-details-title')).toHaveText('Голосовые сообщения');
    await expect(details.getByText('Общих голосовых сообщений пока нет', { exact: true })).toBeVisible();
  });
});
