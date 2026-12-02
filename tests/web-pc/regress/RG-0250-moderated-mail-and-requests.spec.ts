// Источник: Ввод ручных tests, строка 5edc5072-06a3-45ff-b01b-3c597945b33f
// Редакция: d8a40f2fa46ca0cf446c0c50ce0298a35ee4b591951789e6fab45e6fb7466355
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0250 Сохранить одновременно включённые заявки и подтверждение почты', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { permissions:true,moderated:true,link:true }, async f => {
    await f.set('mail',false); await f.set('requests',false);
    await test.step('1. Включить «Подтверждение электронной почты».', () => f.set('mail',true));
    await test.step('2. Включить «Доступ к группе по заявкам».', async () => {
      await f.set('requests',true);
      // Ожидание 1: После шага 2 на экране «Разрешения» оба переключателя включены.
      await expect(f.toggle('mail')).toBeChecked();
      await expect(f.toggle('requests')).toBeChecked();
    });
  });
});
