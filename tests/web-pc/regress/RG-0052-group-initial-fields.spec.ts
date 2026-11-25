// Источник: Ввод ручных tests, строка 8d75d06b-82b7-467d-bb5b-e58974333bc5
// Редакция: 76ce206f15ea9b327520d56b8d435c6d538784cc0d2f94c1ef903e68e5dcdf79
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0052 Проверить начальные поля группы', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await test.step('1. Нажать «Создать».', async () => {
      await wizard.open();
      // Ожидание 1: После шага 1 поля названия и описания пусты, счётчик описания показывает 0.
      await expect(wizard.name).toBeVisible();
      await expect(wizard.name).toHaveValue('');
      await expect(wizard.description).toBeVisible();
      await expect(wizard.description).toHaveValue('');
      await expect(wizard.counter).toBeVisible();
      await expect(wizard.counter).toHaveText('0');
    });
  });
});
