// Источник: Ввод ручных tests, строка d25ce749-8db9-4659-a231-5e96cc088397
// Редакция: 452eb53ded616156cff123d67d89a4157edca78b1c708b1e3823988eb1008e18
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0258 Включить безопасный чат и увидеть включённый мобильный доступ', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { permissions:true }, async f => {
    await f.set('safe',false);
    await expect(f.toggle('mobile')).toBeEnabled();
    await f.set('mobile',false);
    await expect(f.toggle('mobile')).not.toBeChecked();
    await test.step('1. Включить «Безопасный чат».', async () => {
      await f.set('safe',true);
      // Ожидание 1: После шага 1 включены «Безопасный чат» и «Доступ только для мобильных клиентов».
      await expect(f.toggle('safe')).toBeChecked();
      await expect(f.toggle('mobile')).toBeChecked();
    });
  });
});
