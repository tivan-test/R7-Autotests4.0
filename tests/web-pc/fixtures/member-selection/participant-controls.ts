import { expect, type Locator, type Page } from '@playwright/test';

export function controls(page: Page, form: Locator) {
  const chips = form.getByTestId('chip-list').getByTestId('chip-item');
  const chip = (name: string) => chips.filter({ has: page.getByText(name, { exact: true }) });
  const count = form.getByTestId('add-participants-members-count-value');
  const addPhone = form.getByText('Добавить номер телефона', { exact: true });
  const phoneForm = page.getByTestId('add-external-number').filter({ visible: true });
  const phone = phoneForm.getByPlaceholder('Номер телефона', { exact: true });
  const displayName = phoneForm.getByPlaceholder('Имя', { exact: true });
  // Техдолг: .popup--confirmation; проверен: уникален и работает; форма ModalConfirmOneMembers.
  const warning = page.locator('.popup--confirmation').filter({ hasText: 'Продолжить создание группы?', visible: true });
  return { chips, chip, count, addPhone, phoneForm, phone, displayName, warning,
    add: phoneForm.getByRole('button', { name: /^добавить$/i }),
    async selection(names: string[]) {
      await expect(chips).toHaveCount(names.length);
      await expect(count).toHaveText(String(names.length));
      for (const name of names) await expect(chip(name)).toHaveCount(1);
    } };
}

export function crown(row: Locator) {
  // Техдолг: .adminButton__AHYOy; проверен: уникален и работает; кнопка администратора ContactItem.adminButton.
  return row.getByTestId('participant-extra').locator('.adminButton__AHYOy');
}
