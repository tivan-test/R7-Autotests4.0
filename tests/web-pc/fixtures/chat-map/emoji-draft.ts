import { expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../chat';
import { stickerPicker, closePanel } from '../message-composer/sticker-picker';
import { readHistory } from '../chat-dialogs/empty-draft';

export async function visibleRow(tabs: Locator) {
  return tabs.evaluate((element) => {
    const panel = element.parentElement!;
    const buttons = Array.from(panel.querySelectorAll('button')).filter(button => {
      const box = button.getBoundingClientRect();
      return getComputedStyle(button.parentElement!).display === 'grid' && box.width > 0 && box.height > 0 &&
        getComputedStyle(button).visibility === 'visible' && /\p{Extended_Pictographic}/u.test(button.innerText);
    });
    const button = buttons[0];
    if (!button) throw new Error('В панели не найдены кнопки сетки смайликов');
    let scroller = button.parentElement!;
    while (scroller !== panel && !(/auto|scroll/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight)) {
      scroller = scroller.parentElement!;
    }
    const bounds = scroller.getBoundingClientRect();
    const visible = buttons.filter((item) => {
      const rect = item.getBoundingClientRect();
      return scroller.contains(item) && rect.top >= bounds.top && rect.bottom <= bounds.bottom &&
        rect.right > bounds.left && rect.left < bounds.right;
    });
    const first = visible.reduce<HTMLButtonElement | undefined>((top, item) =>
      !top || item.getBoundingClientRect().top < top.getBoundingClientRect().top ? item : top, undefined);
    const top = first?.getBoundingClientRect().top ?? Infinity;
    const firstRow = visible.filter(item => item.parentElement === first?.parentElement &&
      Math.abs(item.getBoundingClientRect().top - top) < 2);
    return {
      row: firstRow.length > 1 ? firstRow.map(item => item.innerText.trim()).join('|') : '',
      scrollTop: scroller.scrollTop,
      scrollable: scroller.scrollHeight > scroller.clientHeight,
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
    };
  });
}

export async function withEmojiDraft(page: Page, testInfo: TestInfo, prefix: string,
  body: (f: { picker: ReturnType<typeof stickerPicker>; chat: Awaited<ReturnType<typeof openPeerChat>>;
    before: string[]; choose(emoji: string): Promise<void> }) => Promise<void>) {
  const chat = await openPeerChat(page);
  const before = await readHistory(chat);
  const picker = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await picker.root.isVisible()) await chat.input.click();
    const value = (await chat.input.innerText()).trim();
    if (value && ['', 'TEST_', 'TEST_😀', 'TEST_😀😉', '😀', '😉'].includes(value)) await chat.input.fill('');
    await expect(chat.input).toHaveText('');
  } }, async () => {
    if (prefix) { await chat.input.fill(prefix); await chat.input.press('End'); }
    await picker.openSmiles();
    await body({ chat, picker, before, async choose(emoji) {
      const button = picker.root.getByRole('button', { name: emoji, exact: true });
      await button.click();
    } });
  });
}

export { closePanel };
