// Источник: Ввод ручных tests, строка 1da8bc1b-d267-493e-9961-34f3490e37c2
// Редакция: 742fccae6b981f25e4c96c173a7402b02343f93d13bb55ddfee76328af2df2d9
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0254 Увидеть разрешение «Индикация поднятых рук для всех» при модерации', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, {  }, async f => {
    await test.step('1. Выбрать «Звонок с модерацией».', () => f.chooseType('Звонок с модерацией'));
    await test.step('2. Нажать «Далее».', async () => {
      await f.permissions();
      // Ожидание 1: После шага 2 в разрешениях доступен пункт «Индикация поднятых рук для всех».
      await expect(f.form.getByText('Индикация поднятых рук для всех',{exact:true})).toBeVisible();
      await expect(f.toggle('hands')).toBeEnabled();
    });
  });
});
