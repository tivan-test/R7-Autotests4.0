// Источник: Ввод ручных tests, строка 30630cad-f224-430c-8853-8eb414ae1955
import { test, expect } from '@playwright/test';

test('SM-0029 Открыть настройки профиля из меню аватара', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/contacts');

  await test.step('Предусловие. Открыть панель текущего пользователя.', async () => {
    const avatar = page.getByTestId('header-profile-avatar');
    await expect(avatar).toHaveCount(1);
    await expect(avatar).toBeVisible();
    await expect(avatar).not.toHaveClass(/disabled/);
    await avatar.click();
  });

  await test.step('1. Нажать «Настройки».', async () => {
    // Техдолг: .user-profile; проверен: уникален и работает; нужен testid панели профиля вместо CSS.
    const profile = page.locator('.user-profile');
    await expect(profile).toHaveCount(1);
    await expect(profile).toBeVisible();
    const settings = profile.getByText('Настройки', { exact: true });
    await expect(settings).toHaveCount(1);
    await expect(settings).toBeVisible();
    await expect(settings).not.toHaveClass(/disabled/);
    await settings.click();

    // Ожидание 1: После шага 1 открыто окно «Настройки». Слева выбран «Профиль», справа в блоке «Данные профиля» видны «Имя», «О себе» и «Статус».
    // Техдолг: .settings-popup; проверен: уникален и работает; нужен testid окна настроек вместо CSS.
    const dialog = page.locator('.settings-popup');
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Настройки', { exact: true })).toBeVisible();
    const profileTab = dialog.getByRole('listitem').filter({ has: page.getByText('Профиль', { exact: true }) });
    await expect(profileTab).toHaveCount(1);
    await expect(profileTab).toBeVisible();
    await expect(profileTab).toHaveClass(/--active/);
    // Техдолг: .settings-list__item--profile; проверен: уникален и работает; CSS-класс может измениться, нужен testid блока данных профиля.
    const profileData = dialog.locator('.settings-list__item--profile');
    await expect(profileData).toHaveCount(1);
    await expect(profileData).toBeVisible();
    await expect(profileData.getByText('Данные профиля', { exact: true })).toBeVisible();
    await expect(profileData.getByText(/(?:^|\s)Имя:(?=\s|$)/)).toBeVisible();
    await expect(profileData.getByText(/(?:^|\s)О себе:(?=\s|$)/)).toBeVisible();
    await expect(profileData.getByText(/(?:^|\s)Статус:(?=\s|$)/)).toBeVisible();
  });
});
