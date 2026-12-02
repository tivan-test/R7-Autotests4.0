// Источник: Ввод ручных tests, строка 5ea88636-96bc-4b72-b245-ae0070091b09
// Редакция: af80610152f2487187760faf12e594790f93c587540d559082015683fa760902
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0077 Переключить форму на поля канала', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await wizard.description.fill('TEST_ABC');
    await test.step('1. Включить «Информационный канал».', () => wizard.enableChannel());
    await test.step('2. Очистить описание канала.', async () => {
      // Техдолг: .js-group-desc; проверен: уникален и работает; поле текущего режима определяется независимо от подписи.
      const description = wizard.form.locator('.js-group-desc');
      await description.fill('');
      // Ожидание 1: После шага 2 поля подписаны «Название канала» и «Описание канала (опционально)».
      await expect(wizard.name).toBeVisible();
      await expect(wizard.name).toHaveAttribute('placeholder', 'Название канала');
      await expect(description).toBeVisible();
      await expect(description).toHaveValue('');
      await expect(description).toHaveAttribute('placeholder', 'Описание канала (опционально)');
    });
  });
});
