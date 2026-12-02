// Источник: Ввод ручных tests, строка 5ec4bc21-ff0d-494c-bd40-7b2f181c27bb
// Редакция: 735651509f3059074c30314248df9450522988ce61912ca629933ef365de500f
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0251 Скрытие настройки участников при переходе к модерации', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, {  }, async f => {
    await f.chooseType('Звонок без модерации');
    await expect(f.form.getByText('Скрыть участников без видео и аудио',{exact:true})).toBeVisible();
    await test.step('1. Выбрать «Звонок с модерацией».', async () => {
      await f.chooseType('Звонок с модерацией');
      // Ожидание 1: После шага 1 выбран звонок с модерацией. Вариант без модерации не выбран, параметр скрытия участников не отображается.
      await expect(f.radio('Звонок с модерацией')).toBeChecked();
      await expect(f.radio('Звонок без модерации')).not.toBeChecked();
      await expect(f.form.getByText('Скрыть участников без видео и аудио',{exact:true})).toBeHidden();
      await expect(f.toggle('hide')).toBeHidden();
    });
  });
});
