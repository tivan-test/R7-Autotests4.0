// Источник: Ввод ручных tests, строка e2f51c3c-6e47-44cf-8234-6104ff17563f
// Редакция: d7ffde8185ae427c6b635e967f011f341f2eed7c882fb0a55ebc3d3a93169ac5
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0255 Проверить независимость разрешений реакций в чате и звонке', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { permissions:true }, async f => {
    await f.set('chat',true); await f.set('call',true);
    await test.step('1. Выключить «Реакции».', async () => {
      await f.set('chat',false);
      // Ожидание 1: После шага 1 реакции в чате выключены, «Реакции в звонке» остаются включёнными.
      await expect(f.toggle('chat')).not.toBeChecked(); await expect(f.toggle('call')).toBeChecked();
    });
    await test.step('2. Включить «Реакции».', () => f.set('chat',true));
    await test.step('3. Выключить «Реакции в звонке».', () => f.set('call',false));
    await test.step('4. Нажать «Далее».', async () => { await f.next.click(); await expect(f.search).toBeVisible(); });
    await test.step('5. Вернуться к разрешениям кнопкой «Назад».', async () => {
      await f.back.click();
      // Ожидание 2: После шага 5 «Реакции» включены, «Реакции в звонке» выключены.
      await expect(f.toggle('chat')).toBeChecked(); await expect(f.toggle('call')).not.toBeChecked();
    });
  });
});
