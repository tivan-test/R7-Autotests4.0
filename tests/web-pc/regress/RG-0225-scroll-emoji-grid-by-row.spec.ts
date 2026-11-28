// Источник: Ввод ручных tests, строка 0c101550-53e3-4d6a-b363-1a8e7873f2a5
// Редакция: 139d2bb483a1253d06ef7186b333205798059d6e5cb2bf6b6452c35108a229e5
import { expect, test } from '@playwright/test';
import { closePanel, withEmojiDraft, visibleRow } from '../fixtures/chat-map/emoji-draft';

test('RG-0225 Прокрутить сетку смайликов до следующего ряда', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, '', async f => {
    const start = await test.step('1. Запомнить первый видимый ряд.', async () => {
      const first = await visibleRow(f.picker.tabs);
      expect(first.scrollable && first.row.length > 0).toBe(true);
      return first;
    });
    await test.step('2. Прокрутить вниз внутри сетки смайликов.', async () => {
      await page.mouse.move(start.x, start.y);
      await page.mouse.wheel(0, 220);
      // Ожидание 1: После шага 2 появились другие смайлики, вкладка «Смайлики» осталась открытой.
      await expect.poll(async () => {
        const view = await visibleRow(f.picker.tabs);
        return view.row.length > 0 && view.row !== start.row && view.scrollTop > start.scrollTop;
      }).toBe(true);
      await expect(f.picker.smiles).toHaveAttribute('data-state', 'active');
    });
    await test.step('Постусловие. Закрыть панель нажатием на свободное место в переписке.', () =>
      closePanel(f.chat, f.picker.root));
  });
});
