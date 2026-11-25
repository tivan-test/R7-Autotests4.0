// Источник: Ввод ручных tests, строка 9e4c5b93-5250-423c-acac-0fc8aee314b9
// Редакция: 6fa1bc2a81c16c2acbd84a397bc1ac3432b3675bb027286f6f209e7aeb540cb5
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0053 Ввести описание и проверить счётчик', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await expect(wizard.description).toHaveValue('');
    await test.step('1. Ввести TEST_ABC в поле описания группы.', async () => {
      await wizard.description.fill('TEST_ABC');
      // Ожидание 1: После шага 1 счётчик описания показывает 8.
      await expect(wizard.counter).toBeVisible();
      await expect(wizard.counter).toHaveText('8');
    });
  });
});
