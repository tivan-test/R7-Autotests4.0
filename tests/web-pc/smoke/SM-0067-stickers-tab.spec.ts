// Источник: Ввод ручных tests, строка 2b383f21-36e1-4c6b-bde7-c956d4c7cee0
// Редакция: 698ad4ab5488bd06ddd2b1658ecf57f555ac987cb4b09757fc46d52e3abd4ef8
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { closePanel, stickerPicker, visibleStickerSets } from '../fixtures/message-composer/sticker-picker';

test('SM-0067 Открыть вкладку «Стикеры»', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с П2 и проверить пустой черновик.', () =>
    openPeerChat(page));
  const panel = stickerPicker(chat);
  await expect(panel.root).toBeHidden();
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePanel(chat, panel.root);
  } }, async () => {
    await test.step('Предусловие. Открыть панель и выбрать «Смайлики».', () => panel.openSmiles());
    await test.step('1. Нажать вкладку «Стикеры».', async () => {
      await panel.stickers.click();
      // Ожидание 1: После шага 1 выделена вкладка «Стикеры», видны названия доступных наборов и картинки стикеров.
      await expect(panel.stickers).toHaveAttribute('data-state', 'active');
      for (const label of [/^MONSTER$/i, /^PANDA$/i]) {
        await expect(panel.root.getByText(label, { exact: true })).toBeVisible();
      }
      await expect.poll(async () => (await visibleStickerSets(panel.tabs)).some(set => set.pictures >= 2)).toBe(true);
    });
    await test.step('Постусловие. Закрыть панель.', () => closePanel(chat, panel.root));
  });
});
