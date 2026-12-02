// Источник: Ввод ручных tests, строка c32d152e-c520-449e-ba08-b0880fb75dcf
// Редакция: 571b5082ec4c4dc0210c0804c6db6b8655294680508e6fcdafb00f458887ed7c
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0269 Открыть пустую форму добавления участника по номеру телефона', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.members();
    const ui = controls(page, f.form);
    await test.step('1. Нажать «Добавить номер телефона».', async () => {
      await ui.addPhone.click();
      // Ожидание 1: После шага 1 открыта форма с полями «Номер телефона» и «Имя». Кнопка «Добавить» недоступна.
      await expect(ui.phone).toBeVisible();
      await expect(ui.phone).toHaveValue('');
      await expect(ui.displayName).toBeVisible();
      await expect(ui.displayName).toHaveValue('');
      await expect(ui.add).toBeDisabled();
    });
  });
});
