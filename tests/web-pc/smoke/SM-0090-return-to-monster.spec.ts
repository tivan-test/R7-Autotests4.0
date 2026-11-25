// Источник: Ввод ручных tests, строка d91fff09-ddcc-44ed-9f7d-03b25ea7ccf7
// Редакция: 3ec95f3c14c90f5ee57f765fc5ae1ee147f7f7d116de24c331830f4986f4612c
import { expect, test } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { stickerPicker } from '../fixtures/message-composer/sticker-picker';
import { messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { openStickers, stickerNavigation, showsPack, closePicker } from '../fixtures/calls-and-stickers/panel';

test('SM-0090 Вернуться к набору MONSTER, сохранив чат без отправки', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const socket=observeMessageCount(page);
  const chat = await openPeerChat(page);
  await expect.poll(socket.live).toBe(true);
  const initialSent=socket.sent();
  const panel = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePicker(chat, panel.root);
  } }, async () => {
    const { original, select } = await test.step('Предусловие. Записать последнее сообщение и выбрать PANDA в нижней полосе.', async () => {
      const original = await readHistory(chat);
      expect(original.length).toBeGreaterThan(0);
      await openStickers(chat);
      const select = await stickerNavigation(chat);
      await select('PANDA');
      await expect.poll(() => showsPack(panel.tabs, 'PANDA')).toBe(true);
      await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(original.at(-1));
      expect(socket.sent()).toBe(initialSent);
      return { original, select };
    });
    await test.step('1. В той же нижней полосе нажать миниатюру MONSTER.', async () => {
      await select('MONSTER');
      // Ожидание 1: После шага 1 снова показан набор MONSTER.
      await expect.poll(() => showsPack(panel.tabs, 'MONSTER')).toBe(true);
    });
    await test.step('2. Закрыть панель нажатием на свободное место в переписке.', async () => {
      await closePicker(chat, panel.root);
      // Ожидание 2: После шага 2 последнее сообщение чата осталось прежним, новый стикер не отправлен.
      await expect(panel.root).toBeHidden();
      await assertSameChat(chat);
      await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(original.at(-1));
      expect(socket.sent()).toBe(initialSent);
    });
  });
});
