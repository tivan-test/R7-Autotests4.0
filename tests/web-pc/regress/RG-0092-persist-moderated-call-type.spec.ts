// Источник: Ввод ручных tests, строка 129a91e8-2364-4a20-a104-4b8843ec3084
// Редакция: fd4dd30b8418459258c7b24edf5cf0b8a2b3d2944f034db667990091c05bb57b
import { expect, test } from '@playwright/test';
import { withSettingsGroup, editor } from '../fixtures/group-files/settings';

test('RG-0092 Сохранить тип «Звонок с модерацией» для группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const edit = editor(page);
    await edit.open(name);
    await edit.tab('Тип звонка').click();
    await expect(edit.tab('Возможный тип звонка')).toBeVisible();
    await expect(edit.radio('Звонок без модерации')).toBeChecked();
    await test.step('1. В группе без модерации выбрать «Звонок с модерацией».', async () => {
      await edit.tab('Звонок с модерацией').click();
      await expect(edit.radio('Звонок с модерацией')).toBeChecked();
    });
    await test.step('2. Нажать «Сохранить».', async () => {
      await edit.save.click();
      await edit.saveIfParent();
    });
    await test.step('3. Снова открыть «Тип звонка» в настройках этой группы.', async () => {
      await edit.open(name);
      await edit.tab('Тип звонка').click();
      // Ожидание 1: После шага 3 выбран «Звонок с модерацией».
      await expect(edit.radio('Звонок с модерацией')).toBeChecked();
    });
  });
});
