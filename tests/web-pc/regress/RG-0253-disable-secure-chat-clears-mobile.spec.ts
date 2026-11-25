// Источник: Ввод ручных tests, строка cf0a36e2-30e8-481f-a7f6-10b171acb684
// Редакция: 30c3c9225b9d0d87b23ab9eceda1ec497933aa9111dbb8e2254c640f158da266
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0253 Отключить безопасный чат и проверить мобильное ограничение', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { permissions:true }, async f => {
    await f.set('safe',false); await f.set('mobile',false); await f.set('safe',true);
    await expect(f.toggle('mobile')).toBeChecked();
    await test.step('1. Выключить «Безопасный чат».', async () => {
      await f.set('safe',false);
      // Ожидание 1: После шага 1 оба переключателя, «Безопасный чат» и «Доступ только для мобильных клиентов», выключены.
      await expect(f.toggle('safe')).not.toBeChecked();
      await expect(f.toggle('mobile')).not.toBeChecked();
    });
  });
});
