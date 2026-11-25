// Источник: Ввод ручных tests, строка 69c51e1c-7b4a-4ef2-96d7-8decd3d1085c
// Редакция: 88ff99470529148fb389e5481cd47b4d401759b0593981b276b8fa57dfdab43c
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0252 Выключить внешнюю ссылку и проверить недоступность срока', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { link:true }, async f => {
    await expect(f.duration).toBeVisible();
    await test.step('1. Выключить «Внешняя ссылка».', async () => {
      await f.set('external',false);
      // Ожидание 1: После шага 1 на этом экране отсутствует выбор срока ссылки.
      await expect(f.duration).toBeHidden();
      await expect(f.menu).toBeHidden();
    });
  });
});
