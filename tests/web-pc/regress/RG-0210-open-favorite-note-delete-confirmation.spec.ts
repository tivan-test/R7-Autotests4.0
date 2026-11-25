// Источник: Ввод ручных tests, строка e80e8e3f-8c9d-44a9-8e98-390f601a2212
// Редакция: 537d217ecbd8155f8e364d5d047b57d6b64bec11b940d00dca08cd429b7af493
import { expect, test } from '@playwright/test';
import { withFavoriteNote } from '../fixtures/saved-messages/retained-favorite-note';

test('RG-0210 Открыть подтверждение удаления своей заметки', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFavoriteNote(page, testInfo, async f => {
    await f.note.openMenu();
    await test.step('1. Выбрать «Удалить».', async () => {
      await f.note.option('Удалить').click();
      // Ожидание 1: После шага 1 появляется подтверждение удаления одного сообщения с кнопками «Отменить» и «Да».
      await expect(f.remove).toBeVisible();
      await expect(f.remove.getByRole('button', { name: /^отменить$/i })).toBeVisible();
      await expect(f.remove.getByRole('button', { name: /^да$/i })).toBeVisible();
    });
    await f.remove.getByRole('button', { name: /^отменить$/i }).click();
  });
});
