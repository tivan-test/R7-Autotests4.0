// Источник: Ввод ручных tests, строка 0ff4edbd-b78d-48c4-8354-ad284cba1904
// Редакция: 0241653cd103b191fec8e4e6d3d10af519b064ea8c7d4da857cfb0239d274841
import { expect, test } from '@playwright/test';
import { withSettingsGroup, editor, groupTile } from '../fixtures/group-files/settings';

test('RG-0098 Новое название сохраняется в настройках группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name, newName) => {
    const edit = editor(page);
    await edit.open(name);
    await expect(edit.name).toHaveValue(name);
    await test.step('1. В поле названия ввести новое имя.', async () => {
      await edit.name.fill(newName);
    });
    await test.step('2. Нажать «Сохранить».', async () => {
      await edit.saveParent();
      await expect(groupTile(page, newName)).toHaveCount(1);
      await expect(groupTile(page, name)).toHaveCount(0);
    });
    await test.step('3. Снова открыть «Настройки группы».', () => edit.open(newName));
    await test.step('4. Посмотреть поле названия.', async () => {
      // Ожидание 1: После шага 4 в поле сохранено новое название, введённое П1.
      await expect(edit.name).toHaveValue(newName);
    });
  }, true);
});
