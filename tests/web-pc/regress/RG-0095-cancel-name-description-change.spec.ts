// Источник: Ввод ручных tests, строка 8a0a7e07-a37c-4eb9-9631-6d3896859a40
// Редакция: c47fa4edd9efe08c2c8dc3a681011d895759ba6f7f8c1f6045df03e3717691ae
import { expect, test } from '@playwright/test';
import { withSettingsGroup, editor } from '../fixtures/group-files/settings';

test('RG-0095 Отменить правку названия и описания группы и увидеть исходные поля у П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const edit = editor(page);
    await edit.open(name);
    await edit.description.fill('TEST_Исходное описание');
    await edit.saveParent();
    await edit.open(name);
    const originalName = await edit.name.inputValue();
    const originalDescription = await edit.description.inputValue();
    expect(originalDescription).toBe('TEST_Исходное описание');
    await test.step('1. Ввести другое название TEST_Черновик и другое описание.', async () => {
      await edit.name.fill('TEST_Черновик');
      await edit.description.fill('TEST_Изменённое описание');
    });
    await test.step('2. Нажать «Отменить».', async () => {
      await edit.cancel.click();
      await expect(edit.form).toBeHidden();
    });
    await test.step('3. Снова открыть «Настройки группы» на П1.', async () => {
      await edit.open(name);
      // Ожидание 1: После шага 3 в полях указаны оба исходных значения.
      await expect(edit.name).toHaveValue(originalName);
      await expect(edit.description).toHaveValue(originalDescription);
    });
  });
});
