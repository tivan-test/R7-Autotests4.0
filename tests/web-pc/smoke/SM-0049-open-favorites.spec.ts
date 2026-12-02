// Источник: Ввод ручных tests, строка 4b18b73a-ae11-4cad-9d95-7e3f3de37c81
// Редакция: 0d6928968de891c659fe561cdc8f361cab589b679725d5f3d86622bbbedc3d1e
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/favorites-and-menu';

test('SM-0049 Открыть «Избранное»', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const main = page.getByTestId('chat-main');
  const favorites = main.getByTestId('chat-info-panel-favorites-info').getByText('Избранное', { exact: true });
  // Техдолг: .user-profile; проверен: уникален и работает; нужен testid панели текущего пользователя.
  const profile = page.locator('.user-profile');
  await page.goto('/contacts');
  await expect(favorites).toBeHidden();
  await expect(profile).toBeHidden();
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await profile.isVisible()) await page.goto('/contacts');
  } }, async () => {
    await test.step('Предусловие. Открыть панель текущего пользователя.', async () => {
      await page.getByTestId('header-profile-avatar').click();
      await expect(profile).toBeVisible();
      await expect(profile.getByText('Перейти в избранное', { exact: true })).toBeVisible();
    });
    await test.step('1. Выбрать «Перейти в избранное».', async () => {
      await profile.getByText('Перейти в избранное', { exact: true }).click();
      // Ожидание 1: После шага 1 открыт чат «Избранное».
      await expect(favorites).toBeVisible();
      await expect(main.getByTestId('messages-list')).toBeVisible();
      await expect(main.getByTestId('chat-keyboard-input')).toBeVisible();
    });
  });
});
