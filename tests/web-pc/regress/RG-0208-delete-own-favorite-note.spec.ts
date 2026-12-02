// Источник: Ввод ручных tests, строка 380f88e2-8179-4795-9ce3-8e44e090090c
// Редакция: 34a5a40949d05c9bef4e6d06717755648a7953e08e2d67532e9bd60fedd5901f
import { expect, test } from '@playwright/test';
import { withFavoriteNote } from '../fixtures/saved-messages/owned-favorite-note';

test('RG-0208 Подтвердить удаление выбранной заметки', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFavoriteNote(page, testInfo, async f => {
    await f.note.openMenu();
    await f.note.option('Удалить').click();
    await expect(f.remove).toBeVisible();
    await test.step('1. Нажать «Да».', async () => {
      await f.remove.getByRole('button', { name: /^да$/i }).click();
      // Ожидание 1: После шага 1 отправленная заметка исчезает из истории «Избранного».
      await expect(f.remove).toBeHidden();
      await expect(page.getByTestId('messages-list')).toBeVisible();
      await expect(f.note.row).toHaveCount(0);
      f.removed();
    });
  });
});
