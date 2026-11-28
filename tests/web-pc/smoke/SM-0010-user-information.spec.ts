// Источник: Ввод ручных tests, строка c93f9435-ce95-453d-a36d-f7a4b8c03ffb
import { test, expect } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { expectCurrentUserProfile } from '../fixtures/profile-settings/current-user-profile';

test('SM-0010 Информация о пользователе', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/');

  await test.step('1. Нажать аватар пользователя в правом верхнем углу.', async () => {
    const avatar = page.getByTestId('header-profile-avatar');
    await expect(avatar).toHaveCount(1);
    await expect(avatar).toBeVisible();
    await avatar.click();

    // Ожидание 1: После шага 1 открыта панель с информацией о текущем пользователе.
    // Техдолг: .user-profile; проверен: уникален и работает; CSS может измениться, нужен testid панели профиля.
    const panel = page.locator('.user-profile');
    await expect(panel).toHaveCount(1);
    await expect(panel).toBeVisible();
    // Техдолг: .user-profile__user-info; проверен: уникален и работает; CSS может измениться, нужен testid информации пользователя.
    const userInfo = panel.locator('.user-profile__user-info');
    await expect(userInfo).toHaveCount(1);
    await expect(userInfo).toBeVisible();
    await expectCurrentUserProfile(userInfo, participantName(1));
  });
});
