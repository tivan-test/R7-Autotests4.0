// Источник: Ввод ручных tests, строка b52394bb-ef3c-4c72-96eb-7391bd1b47ad
// Редакция: 9ac44422b14414990afd0eb4c4ef03968989b4fbb992294146639e93989c125c
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0054 Проверить исходный срок внешней ссылки канала', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await wizard.enableChannel();
    await wizard.name.fill('TEST_Срок');
    await test.step('1. Нажать «Далее».', async () => {
      await wizard.next.click();
      // Ожидание 1: После шага 1 для включённой внешней ссылки выбран срок «без срока».
      await expect(wizard.form.getByText('Создание канала', { exact: true })).toBeVisible();
      await expect(wizard.form.getByLabel('Внешняя ссылка', { exact: true })).toBeChecked();
      await expect(wizard.duration).toBeVisible();
      await expect(wizard.duration).toHaveText('без срока');
    });
  });
});
