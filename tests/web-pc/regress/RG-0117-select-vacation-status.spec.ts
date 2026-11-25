// Источник: Ввод ручных tests, строка c8da2658-a4d4-4fb3-9132-8e063ba079cd
// Редакция: 29de5aa638e4be28d7c0eecdb21587ea253e8873630cc346da13403ec0f13228
import { expect, test } from '@playwright/test';
import { withMood } from '../fixtures/profile-settings/profile';

test('RG-0117 Выбрать статус «В отпуске» в профиле', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMood(page, testInfo, true, async f => {
    await f.status.click();
    await test.step('1. Выбрать «В отпуске».', async () => {
      await page.getByTestId('user-mood-item').filter({ hasText: /^В отпуске$/ }).click();
      // Ожидание 1: После шага 1 в поле «Статус» указано «В отпуске», поле «Подпись к статусу» доступно для ввода.
      await expect(f.status).toHaveText('В отпуске');
      await expect(f.dialog.getByTestId('user-status-input')).toBeEditable();
    });
  });
});
