// Источник: Ввод ручных tests, строка cc694570-06c1-4e6c-a292-365b0d0166cd
// Редакция: f6b1fa8ed7387c0894a71b9201f2d2e9c370f31915d5fb54051c7825201dbede
import { expect, test } from '@playwright/test';
import { withFavoriteNote, favoriteInformation, clearWarning } from '../fixtures/saved-messages/retained-favorite-note';

test('RG-0209 Отменить очистку и проверить сохранение заметки', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFavoriteNote(page, testInfo, async f => {
    const panel = await favoriteInformation(page);
    await panel.getByText('Очистить', { exact: true }).click();
    const warning = clearWarning(page);
    await expect(warning).toBeVisible();
    await test.step('1. Нажать «Отменить» в предупреждении.', async () => {
      await warning.getByRole('button', { name: /^отменить$/i }).click();
      // Ожидание 1: После шага 1 предупреждение закрыто. Чат «Избранное» и тестовое сообщение по-прежнему видны.
      await expect(warning).toBeHidden();
      await expect(panel.getByTestId('chat-info-panel-favorites-info')).toContainText('Избранное');
      await expect(page.getByTestId('chat-main').getByTestId('messages-list')).toBeVisible();
      await expect(f.note.content).toBeVisible();
      await expect(f.note.content).toHaveText(f.text);
    });
  });
});
