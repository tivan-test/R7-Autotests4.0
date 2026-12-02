// Источник: Ввод ручных tests, строка 891c277b-ac4f-43b9-8f7d-6b962fb2d4ce
// Редакция: b7c636b616eeca2f6e9d4f52038673a8bf2ceaaf12463d7aedf23b742d15b752
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0050 Раскрыть варианты срока действия ссылки канала', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await wizard.enableChannel();
    await wizard.name.fill('TEST_Срок');
    await wizard.next.click();
    await expect(wizard.form.getByText('Создание канала', { exact: true })).toBeVisible();
    const external = wizard.form.getByLabel('Внешняя ссылка', { exact: true });
    if (!(await external.isChecked())) await wizard.form.getByText('Внешняя ссылка', { exact: true }).click();
    await expect(external).toBeChecked();
    await expect(wizard.duration).toHaveText('без срока');
    await test.step('1. Раскрыть список сроков действия внешней ссылки.', async () => {
      await wizard.duration.click();
      // Ожидание 1: После шага 1 список предлагает «2 часа», «1 день», «7 дней», «3 месяца» и «без срока». Текущий выбор отмечен.
      await expect(wizard.menu).toBeVisible();
      await expect(wizard.options).toHaveCount(5);
      for (const value of ['2 часа', '1 день', '7 дней', '3 месяца', 'без срока']) {
        await expect(wizard.menu.getByText(value, { exact: true })).toBeVisible();
      }
      await expect(wizard.selected).toHaveText('без срока');
      await expect(wizard.check).toBeVisible();
    });
  });
});
