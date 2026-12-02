// Источник: Ввод ручных tests, строка 9b9e72a8-9076-4571-b2ad-c4468d82d5a7
// Редакция: 6cbb98727d3dc378d0647f5e34b199cfccda6b542fdcc1322126aeb8b155a620
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';

test('RG-0261 Включить «Индикацию поднятых рук для всех»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.next.click();
    await f.chooseType('Звонок с модерацией');
    await f.next.click();
    const label = 'Индикация поднятых рук для всех';
    await expect(f.form.getByLabel(label, { exact: true })).not.toBeChecked();
    await test.step('1. Включить «Индикация поднятых рук для всех».', async () => {
      await f.form.getByText(label, { exact: true }).click();
      // Ожидание 1: После шага 1 переключатель включён.
      await expect(f.form.getByLabel(label, { exact: true })).toBeChecked();
    });
  });
});
