// Источник: Ввод ручных tests, строка 0788a8be-fa3d-4c81-aad6-9352f29aaf5f
// Редакция: fbd1f474106ed9109986b7d6435c2a4c1fbd2e67b57a9cd3e2b9db29f51fa920
import { expect, test } from '@playwright/test';
import { withSettings } from '../fixtures/contact-search/profile-settings';

test('RG-0063 Отменить настройки и вернуться в «Контакты»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withSettings(page, testInfo, async s => {
    await s.tab('Локализация').click();
    await expect(s.tab('Локализация')).toHaveClass(/--active/);
    await test.step('1. Нажать «Отменить» в окне настроек.', async () => {
      await s.cancel.click();
      // Ожидание 1: После шага 1 окно «Настройки» закрыто, открыт раздел «Контакты».
      await expect(s.dialog).toBeHidden();
      await expect(page).toHaveURL(/\/contacts(?:[/?#]|$)/);
      await expect(page.getByTestId('users-search-input')).toBeVisible();
    });
  });
});
