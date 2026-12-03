// Источник: Ввод ручных tests, строка 80d09c7b-0851-49b5-878f-39d241f4fd52
import { test, expect } from '@playwright/test';
import { withTestCleanup } from '../fixtures/favorites-and-menu';

test('SM-0032 Включить режим «Не беспокоить»', { tag: ['@smoke', '@accounts-1'] }, async ({ page }, testInfo) => {
  const avatar = page.getByTestId('header-profile-avatar');
  // Техдолг: .user-profile; проверен: уникален и работает; риск: изменение класса карточки; добавить: user-profile.
  const profile = page.locator('.user-profile');
  const toggle = profile.getByTestId('do-not-disturb-switch-wrapper');
  let restore = false;

  async function openFreshProfile() {
    await page.goto('/contacts');
    await expect(avatar).toHaveCount(1);
    await expect(avatar).toBeVisible();
    await expect(avatar).toBeEnabled();
    await avatar.click();
    await expect(profile).toHaveCount(1);
    await expect(profile).toBeVisible();
    await expect(toggle).toHaveCount(1);
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('data-state', /^(true|false)$/);
  }

  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (!restore) return;
    await test.step('Постусловие. Выключить режим и проверить состояние после повторной загрузки.', async () => {
      await openFreshProfile();
      if (await toggle.getAttribute('data-state') === 'true') {
        await expect(toggle).toBeEnabled();
        const [response] = await Promise.all([
          page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.origin === new URL(page.url()).origin && url.pathname === '/api/v2/user/dnd'
              && response.request().method() === 'POST' && response.request().postDataJSON()?.state === 0;
          }),
          toggle.click(),
        ]);
        expect(response.status(), 'Сервер подтвердил отключение режима до перезагрузки').toBe(200);
        expect(await response.finished()).toBeNull();
      }
      await expect(toggle).toHaveAttribute('data-state', 'false');
      await openFreshProfile();
      await expect(toggle).toHaveAttribute('data-state', 'false');
    });
  } }, async () => {
    await test.step('Предусловие. Открыть панель П1 и проверить, что режим выключен.', async () => {
      await openFreshProfile();
      await expect(toggle).toHaveAttribute('data-state', 'false');
    });

    await test.step('1. Включить переключатель «Не беспокоить».', async () => {
      await expect(toggle).toBeVisible();
      await expect(toggle).toBeEnabled();
      await expect(toggle).toHaveAttribute('data-state', 'false');
      restore = true;
      await toggle.click();
      // Ожидание 1: После шага 1 переключатель включён. В карточке профиля под данными пользователя видна отметка «Не беспокоить».
      await expect(toggle).toHaveAttribute('data-state', 'true');
      // Техдолг: .user-profile__user-info; проверен: уникален и работает; риск: изменение класса блока данных; добавить: user-profile-user-info.
      const info = profile.locator('.user-profile__user-info');
      await expect(info).toHaveCount(1);
      await expect(info.getByText('Не беспокоить', { exact: true })).toBeVisible();
    });
  });
});
