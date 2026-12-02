// Источник: Ввод ручных tests, строка c918719b-903f-4f7c-806e-aac26344c83d
// Редакция: 6a3c31ab7dd3c3ec2399d3fa804a292e193b0aba37294ea8c0985aaff6eac019
import { expect, test } from '@playwright/test';
import { withMembers,openPhone,closePhone } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';

test('RG-0153 Убедиться, что участника нельзя добавить по номеру из одних букв', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMembers(page,testInfo,undefined,1,async (f,ui) => {
    await openPhone(ui); await ui.displayName.fill('TEST_Номер');
    await test.step('1. Попробовать ввести в поле номера буквы «абв».', () => ui.phone.pressSequentially('абв'));
    await test.step('2. Посмотреть состояние «Добавить».', async () => {
      // Ожидание 1: После шага 2 одни буквы не позволяют добавить телефонного участника.
      await expect(ui.add).toBeVisible(); await expect(ui.add).toBeDisabled();
    });
    await test.step('3. Нажать «Отменить».', async () => {
      await closePhone(ui);
      // Ожидание 2: После шага 3 в выбранных участниках телефонной записи нет.
      await expect(f.search).toBeVisible();
      await expect(ui.chip('TEST_Номер')).toBeHidden(); await expect(ui.chips).toHaveCount(0);
    });
  });
});
