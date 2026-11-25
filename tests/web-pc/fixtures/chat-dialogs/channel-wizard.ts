import { expect, type Page } from '@playwright/test';

export function channelWizard(page: Page) {
  // Техдолг: .popup--group-settings; проверен: уникален и работает; нужен testid мастера.
  const form = page.locator('.popup--group-settings').filter({ visible: true });
  // Техдолг: .js-title; проверен: уникален и работает; нужен testid заголовка текущего экрана мастера.
  const title = form.locator('.js-title');
  const name = form.getByTestId('create-group-name-input');
  const mode = form.getByTestId('group-chat-switch-wrapper');
  const next = form.getByRole('button', { name: /^далее$/i });
  return {
    form, title, name, next,
    async openGroup() {
      await page.goto('/chats');
      await expect(form).toHaveCount(0);
      await page.getByRole('button', { name: /^создать$/i }).click();
      await expect(title).toBeVisible();
      await expect(title).toHaveText('Создание группы');
      await expect(name).toHaveAttribute('placeholder', 'Название группы');
      await expect(name).toHaveValue('');
    },
    async switchToChannel() {
      const toggle = mode.getByLabel('Информационный канал', { exact: true });
      await expect(toggle).not.toBeChecked();
      await mode.getByText('Информационный канал', { exact: true }).click();
      await expect(toggle).toBeChecked();
      await expect(name).toHaveAttribute('placeholder', 'Название канала');
    },
    async closeDraft() {
      // На экранe разрешений нет кнопки отмены. Переход в чаты закрывает незавершённый мастер.
      if (await form.isVisible()) await page.goto('/chats');
      await expect(form).toHaveCount(0);
    },
  };
}
