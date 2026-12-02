// Источник: Ввод ручных tests, строка f8011d14-17ef-45c8-813d-c9100702cb94
// Редакция: e36e34ff984c873d586b595529b310e425cb5bdc215d7b08d5d9afa2796d73e0
import { expect, test } from '@playwright/test';
import { settings } from '../fixtures/profile-settings/profile';

test('RG-0114 Открыть редактирование поля «О себе»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const dialog = await settings(page);
  // Техдолг: .settings-list__item--profile; проверен: уникален и работает; нужен testid блока профиля.
  const data = dialog.locator('.settings-list__item--profile');
  await expect(data.getByText('Данные профиля', { exact: true })).toBeVisible();
  const about = data.getByText('О себе:', { exact: true });
  await expect(about).toBeVisible();
  await expect.poll(() => about.evaluate(el => el.nextElementSibling?.textContent?.trim() ?? null)).toMatch(/^(?:О себе)?$/);
  try {
    await test.step('1. Нажать карандаш в блоке «Данные профиля».', async () => {
      // Техдолг: .settings-list__edit-button; проверен: уникален и работает; нужен testid редактирования профиля.
      await data.locator('.settings-list__edit-button').click();
      // Ожидание 1: После шага 1 доступно поле ввода «О себе».
      // Техдолг: #user-description; проверен: уникален и работает; ProfileFieldsBlock. Нужен testid описания.
      const editor = dialog.locator('#user-description');
      await expect(editor).toBeEditable();
      await expect(editor).toHaveValue('');
    });
  } finally {
    await page.goto('/contacts');
    await expect(dialog).toBeHidden();
  }
});
