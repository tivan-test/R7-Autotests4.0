// Источник: Ввод ручных tests, строка ef884441-2528-4284-a995-ff26ea8934b8
import { expect, test } from '@playwright/test';
import { enterNote, openFavorites, removeOwnNote, visibleOwnNote, withTestCleanup } from '../fixtures/favorites-and-menu';

test('SM-0030 Отправить заметку в «Избранное»', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const text = 'TEST_Заметка_' + crypto.randomUUID();
  let sendAttempted = false;
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (sendAttempted) await removeOwnNote(page, text);
  } }, async () => {
    await test.step('Предусловие. Открыть чат «Избранное» П1.', async () => {
      await openFavorites(page);
    });
    await test.step('1. Ввести уникальный текст с префиксом TEST_.', async () => {
      await enterNote(page, text);
    });
    await test.step('2. Нажать Enter.', async () => {
      sendAttempted = true;
      await page.getByTestId('chat-keyboard-input').press('Enter');
      // Ожидание 1: После шага 2 в истории «Избранного» отображается введённый текст.
      const note = await visibleOwnNote(page, text);
      await expect(note).toContainText(text, { useInnerText: true });
    });
  });
});
