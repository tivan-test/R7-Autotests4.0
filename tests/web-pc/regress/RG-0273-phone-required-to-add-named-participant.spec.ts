// Источник: Ввод ручных tests, строка 352b42e7-36a0-4c22-8298-fd062a21d827
// Редакция: 55c123b81d17d08d8584c034a4c015b111f9dcaf9bbdffd848244cb73f043b7d
import { expect, test } from '@playwright/test';
import { openParticipantsStep } from '../fixtures/member-selection/open-participants-step';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0273 Проверить недоступность кнопки «Добавить» при пустом номере', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await openParticipantsStep(f);
    const ui = controls(page, f.form);
    await ui.addPhone.click();
    await expect(ui.phone).toHaveValue('');
    await expect(ui.displayName).toHaveValue('');
    await test.step('1. Заполнить только поле «Имя» текстом TEST_Номер. Поле «Номер телефона» оставить пустым.', async () => {
      await ui.displayName.fill('TEST_Номер');
      // Ожидание 1: После шага 1 «Добавить» недоступно при пустом номере.
      await expect(ui.phone).toHaveValue('');
      await expect(ui.add).toBeDisabled();
    });
  });
});
