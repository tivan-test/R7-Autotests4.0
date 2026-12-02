// Источник: Ввод ручных tests, строка 79106439-7a71-464d-97fa-f1df9fa7dec6
// Редакция: e0461a031a42dbfcf20b8c060339d199af47fdff263dbf35edf1564daee219e0
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { setOption } from '../fixtures/conferences/group';

test('RG-0262 Проверить отсутствие общей индикации рук в режиме без модерации', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.next.click();
    await f.chooseType('Звонок с модерацией');
    await f.next.click();
    const label = 'Индикация поднятых рук для всех';
    await setOption(f.form,label,true);
    await test.step('1. Нажать «Назад».', () => f.back.click());
    await test.step('2. Выбрать «Звонок без модерации».', () => f.chooseType('Звонок без модерации'));
    await test.step('3. Нажать «Далее».', async () => {
      await f.next.click();
      await expect(f.form.getByText('Разрешения', { exact: true })).toBeVisible();
      // Ожидание 1: После шага 3 при звонке без модерации этот пункт отсутствует.
      await expect(f.form.getByText(label, { exact: true })).toBeHidden();
    });
  });
});
