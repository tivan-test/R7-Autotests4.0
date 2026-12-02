// Источник: Ввод ручных tests, строка 6e14d4f3-b5d7-46e4-b521-7563d273987f
// Редакция: 2081e6b9f0c44f854725d5a598a9e6d0c19de188b278afc489256d693788b000
import { expect, test } from '@playwright/test';
import { withSettingsGroup, editor } from '../fixtures/group-files/settings';

test('RG-0094 Сохранить выключенный «Просмотр информации о совещании»', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const edit = editor(page);
    await edit.open(name);
    await edit.tab('Разрешения').click();
    const label = 'Просмотр информации о совещании';
    const meeting = edit.form.getByLabel(label, { exact: true });
    await expect(meeting).toBeChecked();
    await test.step('1. Выключить этот пункт.', async () => {
      await edit.tab(label).click();
      await expect(meeting).not.toBeChecked();
    });
    await test.step('2. Сохранить изменение.', () => edit.save.click());
    await test.step('3. Если открыта родительская форма, нажать в ней «Сохранить».', () => edit.saveIfParent());
    await test.step('4. Закрыть «Настройки группы» → «Разрешения».', async () => {
      if (await edit.form.isVisible()) await edit.cancel.click();
      await expect(edit.form).toBeHidden();
    });
    await test.step('5. Вновь открыть «Настройки группы» → «Разрешения».', async () => {
      await edit.open(name);
      await edit.tab('Разрешения').click();
      // Ожидание 1: После шага 5 показан выключенный переключатель.
      await expect(edit.tab(label)).toBeVisible();
      await expect(meeting).toBeAttached();
      await expect(meeting).not.toBeChecked();
    });
  });
});
