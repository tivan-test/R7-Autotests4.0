// Источник: Ввод ручных tests, строка e43ee846-5c1e-4c75-89bc-73cad2d40f34
// Редакция: acd1110a7ee0edebeff53521643870129a2a64862314f986d3287b5c4a4c66cf
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0257 Сохранить мобильное ограничение при выключенном безопасном чате', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { permissions:true }, async f => {
    await f.set('safe',false); await f.set('mobile',false);
    await test.step('1. Включить только «Доступ только для мобильных клиентов».', () => f.set('mobile',true));
    await test.step('2. Нажать «Далее» до добавления участников, затем «Назад».', () => f.backFromMembers());
    await test.step('3. Посмотреть состояния обоих переключателей.', async () => {
      // Ожидание 1: После шага 3 ограничение по типу клиента включено, «Безопасный чат» выключен.
      await expect(f.toggle('mobile')).toBeChecked();
      await expect(f.toggle('safe')).not.toBeChecked();
    });
  });
});
