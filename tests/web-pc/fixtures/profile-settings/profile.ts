import { withTestCleanup } from '../chat';
import { expect, type Page, type TestInfo } from '@playwright/test';

export async function profileMenu(page: Page) {
  await page.goto('/contacts');
  await page.getByTestId('header-profile-avatar').click();
  // Техдолг: .user-profile; проверен: уникален и работает; нужен testid панели собственного профиля.
  const menu = page.locator('.user-profile');
  await expect(menu).toBeVisible();
  return menu;
}
export async function settings(page: Page) {
  const menu = await profileMenu(page);
  await menu.getByText('Настройки', { exact: true }).click();
  // Техдолг: .settings-popup; проверен: уникален и работает; нужен testid настроек.
  const dialog = page.locator('.settings-popup');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function mood(page: Page) {
  const menu = await profileMenu(page);
  const online = menu.getByText('онлайн', { exact: true });
  await expect(online).toBeVisible();
  // Техдолг: .popup--confirmation; проверен: уникален и работает; ConfirmationModalView оборачивает форму UserMoodView.
  const dialog = page.locator('.popup--confirmation').filter({ has: page.getByTestId('user-mood-select') });
  const title = dialog.getByText('Настраиваемый статус', { exact: true });
  const status = dialog.getByTestId('user-mood-select');
  const cancel = dialog.getByRole('button', { name: /^отменить$/i });
  return { online, dialog, title, status, cancel };
}

export async function withMood(page: Page, testInfo: TestInfo, open: boolean,
  body: (form: Awaited<ReturnType<typeof mood>>) => Promise<void>) {
  const form = await mood(page);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await form.dialog.isVisible()) await form.cancel.click();
    await expect(form.dialog).toBeHidden();
  } }, async () => {
    if (open) {
      await form.online.click();
      await expect(form.title).toBeVisible();
      await expect(form.status).toHaveText('Без статуса');
    }
    await body(form);
  });
}
