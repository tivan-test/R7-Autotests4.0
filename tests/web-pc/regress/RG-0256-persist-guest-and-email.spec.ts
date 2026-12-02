// Источник: Ввод ручных tests, строка e313ed94-af4e-48e1-9ee0-a5f7046442ad
// Редакция: 04d45253eb7baec0eaa732e4d9656873e2a99908cd06c5f79afc117a4b2000ef
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0256 Сохранить подтверждение почты при выключенном гостевом просмотре', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { permissions:true,link:true }, async f => {
    await f.set('guest',true); await f.set('mail',false);
    await test.step('1. Выключить «Просмотр чата гостевыми пользователями».', () => f.set('guest',false));
    await test.step('2. Включить «Подтверждение электронной почты».', () => f.set('mail',true));
    await test.step('3. Нажать «Далее».', async () => { await f.next.click(); await expect(f.search).toBeVisible(); });
    await test.step('4. Вернуться к разрешениям кнопкой «Назад».', async () => {
      await f.back.click();
      // Ожидание 1: После шага 4 «Просмотр чата гостевыми пользователями» выключен, «Подтверждение электронной почты» включено.
      await expect(f.toggle('guest')).not.toBeChecked(); await expect(f.toggle('mail')).toBeChecked();
    });
  });
});
