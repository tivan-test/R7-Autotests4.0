// Источник: Ввод ручных tests, строка 2d53a75e-7dca-41d9-a266-18fe1d25a24f
// Редакция: f1651841dcf1913a65142a8fe53e892a96faac99fe8088ab0838d15987cca667
import { expect, test } from '@playwright/test';
import { withSettingsGroup, editor } from '../fixtures/group-files/settings';

test('RG-0091 Увидеть сохранённое описание при повторном открытии настроек группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const edit = editor(page);
    await edit.open(name);
    await edit.description.fill('TEST_Описание');
    await edit.saveParent();
    await test.step('1. Повторно открыть «Настройки группы».', async () => {
      await edit.open(name);
      // Ожидание 1: После шага 1 в поле описания указано TEST_Описание.
      await expect(edit.description).toHaveValue('TEST_Описание');
    });
  });
});
