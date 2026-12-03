// Источник: Ввод ручных tests, строка 22616d28-0810-4343-803b-a149c6d4a997
// Редакция: fbf9a4bbf05c0724fd2d35b02cc72b78d4b8dac488d0d0fdcfec2d54d7dd3c6c
import { createHash } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { openChatAtLatest } from '../fixtures/chat-dialogs/latest-history';
import { observeStickerCatalog } from '../fixtures/message-composer/sticker-catalog';
import { closePanel, inspectNamedPacks, stickerPicker } from '../fixtures/message-composer/sticker-picker';

async function observeHistory(history: Locator) {
  const { last, atUnreadAnchor } = await history.evaluateAll(([list]) => {
    if (!list?.clientHeight || /\bloading__/.test(list.className)) return { last: null, atUnreadAnchor: false };
    const messageRow = '[data-testid="message"][data-index]';
    // В конце неполной страницы виртуальный список выводит gap после последнего сообщения.
    const rows = [...list.querySelectorAll(`${messageRow}, [data-testid="message-gap"][data-index]`)];
    const bottomRow = rows.at(-1);
    const atBottom = list.scrollHeight - list.clientHeight - list.scrollTop <= 2;
    const bottomMessage = atBottom && bottomRow?.matches(messageRow)
      ? bottomRow.querySelector('[data-testid="message-bubble-wrapper"]') : null;

    // Разделитель стоит сразу после якоря. Кнопка «вниз» продолжает к концу, когда нижняя граница якоря уже в области истории.
    const separator = list.querySelector('[data-testid="message-new"][data-index]');
    const anchor = separator?.previousElementSibling;
    const viewportTop = list.getBoundingClientRect().top + list.clientTop;
    const anchorBottom = anchor?.getBoundingClientRect().bottom;
    const atUnreadAnchor = Boolean(anchor && anchor.matches(messageRow) && anchorBottom !== undefined &&
      Number(anchor.getAttribute('data-index')) + 1 === Number(separator?.getAttribute('data-index')) &&
      anchorBottom > viewportTop && anchorBottom <= viewportTop + list.clientHeight);
    const last = bottomMessage?.id ? {
      id: bottomMessage.id, text: bottomMessage.textContent,
      images: [...bottomMessage.getElementsByTagName('img')].map(image => image.getAttribute('src')),
    } : null;
    return { last, atUnreadAnchor };
  });
  const signature = last && { id: last.id, digest: createHash('sha256').update(JSON.stringify(last)).digest('hex') };
  return { signature, atUnreadAnchor };
}

test('SM-0068 Перейти к набору PANDA', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  const catalog = observeStickerCatalog(page);
  try {
    const { chat, before: latest } = await test.step('Предусловие. Открыть личный чат П1 с П2 и проверить пустой черновик.', () =>
      openChatAtLatest(page, new URL(baseURL).origin, () => openPeerChat(page), async (chat, lastId) => {
        if (!lastId) throw Error('В личном чате нет требуемого существующего сообщения.');
        const scrollDown = page.getByTestId('chat-main').getByTestId('chat-scroll-down-button');
        const history = () => observeHistory(chat.history);
        await expect.poll(async () => (await history()).signature?.id === lastId || await scrollDown.isVisible()).toBe(true);
        const before = await history();
        if (before.signature?.id !== lastId) {
          await scrollDown.click();
          let needsSecondClick = false;
          await expect.poll(async () => {
            const current = await history();
            needsSecondClick = current.signature?.id !== lastId && !before.atUnreadAnchor && current.atUnreadAnchor;
            return current.signature?.id === lastId || needsSecondClick;
          }).toBe(true);
          if (needsSecondClick && (await history()).signature?.id !== lastId) await scrollDown.click();
        }
        await expect.poll(async () => (await history()).signature?.id).toBe(lastId);
      }));
    const panel = stickerPicker(chat);
    await expect(panel.root).toBeHidden();
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (await panel.root.isVisible()) await closePanel(chat, panel.root);
    } }, async () => {
      const { original, packs } = await test.step('Предусловие. Записать последнее сообщение и проверить исходный набор MONSTER.', async () => {
        const history = () => observeHistory(chat.history);
        let original: Awaited<ReturnType<typeof observeHistory>>['signature'] = null;
        await expect.poll(async () => {
          const { signature } = await history();
          if (!signature || signature.id !== latest.at(-1)) return false;
          original = signature;
          return true;
        }).toBe(true);
        expect(original).not.toBeNull();
        await panel.openSmiles();
        await panel.stickers.click();
        await expect(panel.stickers).toHaveAttribute('data-state', 'active');
        const packs = await inspectNamedPacks(panel, catalog);
        await expect.poll(() => packs.shown('MONSTER')).toBe(true);
        await expect.poll(() => packs.selected('MONSTER')).toBe(true);
        return { original, packs };
      });
      await test.step('1. В нижней полосе наборов нажать миниатюру PANDA. Картинки в основной сетке оставить без выбора.', async () => {
        await packs.choose('PANDA');
        // Ожидание 1: После шага 1 в области выбора видны название PANDA и картинки этого набора.
        await expect(panel.stickers).toHaveAttribute('data-state', 'active');
        await expect.poll(() => packs.shown('PANDA')).toBe(true);
        await assertSameChat(chat);
        await expect.poll(async () => {
          const [{ signature }, activeTab, emptyDraft] = await Promise.all([
            observeHistory(chat.history),
            panel.stickers.filter({ visible: true }).evaluateAll(([tab]) => tab?.getAttribute('data-state') === 'active'),
            chat.input.filter({ visible: true }).evaluateAll(([input]) => input?.textContent?.trim() === ''),
          ]);
          return { signature, activeTab, emptyDraft };
        }).toEqual({ signature: original, activeTab: true, emptyDraft: true });
      });
    });
  } finally { catalog.dispose(); }
});
