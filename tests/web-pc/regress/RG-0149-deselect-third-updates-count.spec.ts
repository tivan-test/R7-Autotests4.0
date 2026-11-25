// Источник: Ввод ручных tests, строка 8ea1a0b3-c496-452b-b9f1-3b9f986b0171
// Редакция: 3dcafbdce2e865b8b42674c06085953a3542f4a883d87af82da6b3a46f3d89fa
import { expect, test } from '@playwright/test';
import { withMembers } from '../fixtures/selected-members/participants';
import { thirdName } from '../fixtures/conferences/group';

test('RG-0149 Снять последнего выбранного участника', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withMembers(page,testInfo,browser,3,async (f,ui) => {
    const name=thirdName(); await f.select(name); await ui.selection([name]);
    const row=f.nameRow(name);
    await test.step('1. Найти П3 в списке и ещё раз нажать его выделенную строку.', async () => {
      await expect(row).toHaveAttribute('data-state','checked'); await row.click();
      // Ожидание 1: После шага 1 имя П3 исчезло из выбранных, в списке его строка больше не выделена. Счётчик равен 0.
      await expect(row).toBeVisible(); await expect(row).not.toHaveAttribute('data-state','checked');
      await expect(ui.chip(name)).toBeHidden(); await ui.selection([]);
    });
  });
});
