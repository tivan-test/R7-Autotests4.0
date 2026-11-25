// Источник: Ввод ручных tests, строка 5ec3268c-e6c5-450e-bce1-73a1ef3c348c
// Редакция: 5163177969a60c5bdc86ee57bca4e14244339d4786fd1c38beac804b8fbe358f
import { expect, test } from '@playwright/test';
import { withFavoriteNote, favoriteInformation, clearWarning } from '../fixtures/saved-messages/retained-favorite-note';

test('RG-0211 Открыть предупреждение об очистке «Избранного»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFavoriteNote(page, testInfo, async f => {
    const panel = await favoriteInformation(page);
    await test.step('1. Нажать «Очистить» внизу панели.', async () => {
      await panel.getByText('Очистить', { exact: true }).click();
      // Ожидание 1: После шага 1 открыто предупреждение «Вы действительно хотите удалить все данные из личного архива?» с кнопками «Отменить» и «Да».
      const warning = clearWarning(page);
      await expect(warning).toBeVisible();
      await expect(warning.getByRole('button', { name: /^отменить$/i })).toBeVisible();
      await expect(warning.getByRole('button', { name: /^да$/i })).toBeVisible();
    });
    await clearWarning(page).getByRole('button', { name: /^отменить$/i }).click();
    await expect(f.note.content).toBeVisible();
  });
});
