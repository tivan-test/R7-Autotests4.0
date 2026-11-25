// Источник: Ввод ручных tests, строка 22616d28-0810-4343-803b-a149c6d4a997
// Редакция: fbf9a4bbf05c0724fd2d35b02cc72b78d4b8dac488d0d0fdcfec2d54d7dd3c6c
import { createHash } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { closePanel, inspectPacks, stickerPicker, visibleStickerSets } from '../fixtures/message-composer/sticker-picker';

async function lastMessageSignature(history: Locator) {
  const last = await history.getByTestId('message').evaluateAll(messages => {
    const bottomMessage = messages.reduce<Element | undefined>((bottom, message) =>
      !bottom || message.getBoundingClientRect().bottom > bottom.getBoundingClientRect().bottom
        ? message : bottom, undefined);
    if (!bottomMessage) return null;
    return {
      id: bottomMessage.getAttribute('data-id'), text: bottomMessage.textContent,
      images: [...bottomMessage.getElementsByTagName('img')].map(image => image.getAttribute('src')),
    };
  });
  return last && createHash('sha256').update(JSON.stringify(last)).digest('hex');
}

test('SM-0068 Перейти к набору PANDA', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с П2 и проверить пустой черновик.', () =>
    openPeerChat(page));
  const panel = stickerPicker(chat);
  const covers = (name: string) => visibleStickerSets(panel.tabs).then(sets =>
    sets.some(set => set.name.toUpperCase() === name && set.pictures >= 2));
  await expect(panel.root).toBeHidden();
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePanel(chat, panel.root);
  } }, async () => {
    const { original, packs } = await test.step('Предусловие. Записать последнее сообщение и проверить исходный набор MONSTER.', async () => {
      await expect.poll(() => lastMessageSignature(chat.history)).not.toBeNull();
      const signature = await lastMessageSignature(chat.history);
      expect(signature).not.toBeNull();
      await panel.openSmiles();
      await panel.stickers.click();
      await expect(panel.stickers).toHaveAttribute('data-state', 'active');
      await expect.poll(() => covers('MONSTER')).toBe(true);
      const packs = await inspectPacks(panel);
      expect(packs.names).toEqual(expect.arrayContaining(['MONSTER', 'PANDA']));
      await packs.restoreFirstPack();
      await expect.poll(packs.current).toBe('MONSTER');
      await expect.poll(() => packs.selected('MONSTER')).toBe(true);
      return { original: signature, packs };
    });
    await test.step('1. В нижней полосе наборов нажать миниатюру PANDA. Картинки в основной сетке оставить без выбора.', async () => {
      await packs.choose('PANDA');
      // Ожидание 1: После шага 1 в области выбора видны название PANDA и картинки этого набора.
      await expect(panel.stickers).toHaveAttribute('data-state', 'active');
      await expect.poll(() => covers('PANDA')).toBe(true);
      await expect.poll(packs.current).toBe('PANDA');
      if (process.env.R7_W03_DIAG === '1') console.log('Отметка миниатюры PANDA после перехода:', await packs.selected('PANDA'));
      await assertSameChat(chat);
      await expect.poll(() => lastMessageSignature(chat.history)).toBe(original);
    });
  });
});
