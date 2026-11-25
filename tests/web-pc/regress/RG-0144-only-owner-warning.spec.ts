// Источник: Ввод ручных tests, строка 689218d1-619d-42c8-bd33-bdd05c7257b3
// Редакция: dbd04b25a3d30a73ddfdb1ea3eb5a6d4b375381285cf89b79b4f474f4fa039f8
import { expect, test } from '@playwright/test';
import { withMembers } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';

test('RG-0144 Открыть предупреждение при пустом выборе участников', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMembers(page,testInfo,undefined,1,async (f,ui) => {
    await test.step('1. Нажать «Создать», оставив список выбранных участников пустым.', async () => {
      await f.create.click();
      // Ожидание 1: После шага 1 появляется вопрос «Продолжить создание группы?» и пояснение «Вы единственный участник в группе».
      await expect(ui.warning.getByText('Продолжить создание группы?',{exact:true})).toBeVisible();
      await expect(ui.warning.getByText('Вы единственный участник в группе',{exact:true})).toBeVisible();
    });
  });
});
