import { expect, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';

export function channelWizard(page: Page) {
  // Техдолг: .popup--group-settings; проверен: уникален и работает; окно мастера по EditLinkElements.
  const form = page.locator('.popup--group-settings').filter({ visible: true });
  const name = form.getByTestId('create-group-name-input');
  const description = form.getByPlaceholder('Описание группы (опционально)', { exact: true });
  // Техдолг: .js-group-desc-length; проверен: уникален и работает; счётчик описания из исторического RG-0017.
  const counter = form.locator('.js-group-desc-length');
  const channel = form.getByTestId('group-chat-switch-wrapper');
  const next = form.getByRole('button', { name: /^далее$/i });
  // Техдолг: .js-select-value; проверен: уникален и работает; селектор срока EditLinkElements.
  const duration = form.locator('.js-select-value').filter({ visible: true });
  // Техдолг: .settings-list__select; проверен: уникален и работает; меню LinkDurationElements.
  const menu = page.locator('.settings-list__select').filter({ visible: true });
  // Техдолг: .js-select-item; проверен: уникален и работает; все варианты в видимом меню LinkDurationElements.
  const options = menu.locator('.js-select-item');
  // Техдолг: .select-menu__item--selected; проверен: уникален и работает; выбранный вариант LinkDurationElements.
  const selected = menu.locator('.select-menu__item--selected');
  // Техдолг: .select-menu__icon-check; проверен: уникален и работает; видимая отметка выбранного срока.
  const check = selected.locator('.select-menu__icon-check');
  return {
    form, name, description, counter, next, duration, menu, options, selected, check,
    async open() {
      await page.getByRole('button', { name: /^создать$/i }).click();
      await expect(form.getByText('Создание группы', { exact: true })).toBeVisible();
    },
    async enableChannel() {
      const toggle = channel.getByLabel('Информационный канал', { exact: true });
      await expect(toggle).not.toBeChecked();
      await channel.getByText('Информационный канал', { exact: true }).click();
      await expect(toggle).toBeChecked();
    },
  };
}

export async function withClosedWizard(page: Page, testInfo: TestInfo,
  body: (wizard: ReturnType<typeof channelWizard>) => Promise<void>) {
  const wizard = channelWizard(page);
  await page.goto('/chats');
  await expect(page.getByRole('button', { name: /^создать$/i })).toBeVisible();
  await expect(wizard.form).toBeHidden();
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    await page.goto('/chats');
    await expect(page.getByRole('button', { name: /^создать$/i })).toBeVisible();
    await expect(wizard.form).toBeHidden();
  } }, () => body(wizard));
}
