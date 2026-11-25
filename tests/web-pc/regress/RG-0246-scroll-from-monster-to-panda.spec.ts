// Источник: Ввод ручных tests, строка 6bc8ae55-2efa-46db-9f92-8811c44f3a3f
// Редакция: 2412ad46a09ed7d9560c2169661332475581e216a51ceba00eda31700bd23d94
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { stickerPicker, visibleStickerSets } from '../fixtures/message-composer/sticker-picker';
import { blankHistory } from '../fixtures/personal-messages/private-text';

test('RG-0246 Прокрутить каталог от MONSTER до PANDA', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const socket = observeMessageCount(page);
  const chat = await openPeerChat(page);
  await expect.poll(socket.live).toBe(true);
  const before = socket.sent();
  const picker = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await picker.root.isVisible()) await blankHistory(chat.history);
  } }, async () => {
    await picker.openSmiles();
    await picker.stickers.click();
    await expect.poll(() => visibleStickerSets(picker.tabs).then(sets => sets.some(set => set.pictures > 0))).toBe(true);
    await picker.root.evaluate(root => {
      let grid = root.querySelector('button img')?.parentElement;
      while (grid && grid !== root) {
        if (grid.scrollHeight > grid.clientHeight && /auto|scroll/.test(getComputedStyle(grid).overflowY)) {
          grid.scrollTo({ top:0, behavior:'instant' });
          return;
        }
        grid = grid.parentElement;
      }
      throw Error('Не найдена прокручиваемая область стикеров.');
    });
    await expect.poll(() => visibleStickerSets(picker.tabs).then(sets =>
      sets.some(item => item.name.toUpperCase() === 'MONSTER' && item.pictures > 0))).toBe(true);
    await test.step('1. Прокрутить вниз до заголовка PANDA.', async () => {
      const point = await picker.root.evaluate(root => {
        for (const img of root.querySelectorAll('button img')) {
          const rect = img.getBoundingClientRect();
          const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
          if (rect.width && img.closest('button')?.contains(document.elementFromPoint(x, y))) return { x, y };
        }
        throw Error('Нет видимой картинки для прокрутки списка.');
      });
      await page.mouse.move(point.x, point.y);
      await expect.poll(async () => {
        await page.mouse.wheel(0, 95);
        return (await visibleStickerSets(picker.tabs)).some(s => s.name.toUpperCase() === 'PANDA' && s.pictures > 0);
      }).toBe(true);
      // Ожидание 1: После шага 1 показан следующий набор PANDA и его стикеры. Вкладка осталась открытой, в чат ничего не отправлено.
      await expect(picker.stickers).toHaveAttribute('data-state', 'active');
      expect(socket.sent()).toBe(before);
    });
    await blankHistory(chat.history);
    await expect(picker.root).toBeHidden();
  });
});
