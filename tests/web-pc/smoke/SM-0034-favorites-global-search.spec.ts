// Источник: Ввод ручных tests, строка 98f1a697-97a8-4992-bd5f-b78620a6ecf9
import { expect, test } from '@playwright/test';
import { enterNote, openFavorites, removeOwnNote, visibleOwnNote, withTestCleanup } from '../fixtures/favorites-and-menu';

test('SM-0034 Найти заметку «Избранного» в общем поиске', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateHour = pad(now.getDate()) + '.' + pad(now.getMonth() + 1) + '.' + now.getFullYear() + pad(now.getHours());
  // Уникальный суффикс отличает заметку от заметок П1 с датой и часом других прогонов.
  const text = dateHour + ' ' + crypto.randomUUID();
  const globalSearch = page.getByTestId('users-search-input');
  let sendAttempted = false;
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (sendAttempted) await removeOwnNote(page, text);
  } }, async () => {
    await test.step('Предусловие. Подготовить свою заметку и закрытый поиск по чату.', async () => {
      await openFavorites(page);
      await enterNote(page, text);
      sendAttempted = true;
      await page.getByTestId('chat-keyboard-input').press('Enter');
      const note = await visibleOwnNote(page, text);
      await expect(note).toContainText(text, { useInnerText: true });
      await expect(page.getByTestId('chat-message-search-input')).toBeHidden();
    });
    await test.step('1. Нажать поле «Поиск» в верхней панели.', async () => {
      await globalSearch.click();
      await expect(globalSearch).toBeFocused();
    });
    await test.step('2. Ввести полный текст подготовленной заметки.', async () => {
      await globalSearch.fill(text);
      // Ожидание 1: После шага 2 в «Результатах поиска» в разделе «Сообщения» виден результат из «Избранного» с введённой датой и часом.
      const heading = page.getByTestId('search-results-title');
      await expect(heading).toHaveText('Результаты поиска');
      await expect(heading).toBeVisible();
      const messages = page.getByTestId('search-result-messages');
      await expect(messages).toBeVisible();
      const title = messages.getByTestId('search-result-title');
      await expect(title).toHaveText('Сообщения');
      await expect(title).toBeVisible();
      const matchingPreview = page.getByTestId('message-preview-search-item').filter({ hasText: text });
      const row = messages.getByTestId('search-result-list')
        .getByRole('listitem').filter({ has: matchingPreview });
      await expect(row).toHaveCount(1);
      const name = row.getByTestId('contact-header-name-search-item');
      await expect(name).toHaveText('Избранное', { useInnerText: true });
      await expect(name).toBeVisible();
      const preview = row.getByTestId('message-preview-search-item');
      await expect(preview).toHaveCount(1);
      await expect(preview).toBeVisible();
      await expect(preview).toContainText(text, { useInnerText: true });
    });
  });
});
