// Источник: Ввод ручных tests, строка 655f3bf0-82ec-4321-8e08-b104fa907194
// Редакция: 1c451af0c5de5cefbd54e87399dab43fbfc865a1d4d797249d2367c24c1785f5
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0051 Проверить набор параметров звонка на экране канала', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await test.step('1. Включить «Информационный канал».', () => wizard.enableChannel());
    await test.step('2. Нажать «Далее».', async () => {
      await wizard.next.click();
      // Ожидание 1: После шага 2 на экране «Создание канала» есть «Внешняя ссылка», параметры типа группового звонка и добавочного номера отсутствуют.
      await expect(wizard.form.getByText('Создание канала', { exact: true })).toBeVisible();
      await expect(wizard.form.getByText('Внешняя ссылка', { exact: true })).toBeVisible();
      await expect(wizard.form.getByLabel('Внешняя ссылка', { exact: true })).toBeAttached();
      await expect(wizard.form.getByText(/^(Тип звонка|Тип группового звонка|Звонок с модерацией|Звонок без модерации)$/i)).toBeHidden();
      await expect(wizard.form.getByText('Добавочный номер', { exact: true })).toBeHidden();
      await expect(wizard.form.getByLabel('Добавочный номер', { exact: true })).toBeHidden();
    });
  });
});
