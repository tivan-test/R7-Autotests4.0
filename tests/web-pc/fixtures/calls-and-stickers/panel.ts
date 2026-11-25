import { expect, type Locator } from '@playwright/test';
import { diagnostic } from './diagnostic';
import { assertSameChat, type PeerChat } from '../chat';
import { inspectPacks, stickerPicker, visibleStickerSets } from '../message-composer/sticker-picker';

export async function openStickers(chat: PeerChat) {
  const picker = stickerPicker(chat);
  await expect(picker.root).toBeHidden();
  await picker.openSmiles();
  const { stickers } = picker;
  await stickers.click();
  await expect(stickers).toHaveAttribute('data-state', 'active');
}

export function emojiGridVisible(tabs: Locator) {
  return tabs.evaluate(list => {
    const panel = list.parentElement;
    if (!panel) return false;
    const rows = new Set([...panel.querySelectorAll('button')].map(button => button.parentElement));
    return [...rows].some(row => row && getComputedStyle(row).display === 'grid' &&
      [...row.children].filter(button => {
        const rect = button.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return hit && button.contains(hit) && button instanceof HTMLButtonElement && /\p{Extended_Pictographic}/u.test(button.innerText);
      }).length > 1);
  });
}

export function showsPack(tabs: Locator, name: 'MONSTER' | 'PANDA') {
  return visibleStickerSets(tabs).then(sets => sets.some(pack =>
    pack.name.toUpperCase() === name && pack.pictures >= 2));
}

export async function stickerNavigation(chat: PeerChat) {
  const picker = stickerPicker(chat);
  const packs = await inspectPacks(picker);
  expect(packs.names).toEqual(expect.arrayContaining(['PANDA', 'MONSTER']));
  await packs.restoreFirstPack();
  return async (name: 'MONSTER' | 'PANDA') => {
    await diagnostic(chat.page, 'before-' + name);
    await packs.choose(name);
    try { await expect.poll(() => showsPack(picker.tabs, name)).toBe(true); }
    catch (error) { await diagnostic(chat.page, 'failed-' + name, error); throw error; }
  };
}

export async function closePicker(chat: PeerChat, root: Locator) {
  await expect(root).toBeVisible();
  await expect(chat.history).toBeVisible();
  const point = await chat.history.evaluate(list => {
    const rect = list.getBoundingClientRect();
    const left = Math.max(0, rect.left), top = Math.max(0, rect.top);
    const right = Math.min(innerWidth, rect.right), bottom = Math.min(innerHeight, rect.bottom);
    for (let y = top + 4; y < bottom - 4; y += 12) {
      for (let x = left + 4; x < right - 4; x += 12) {
        const hit = document.elementFromPoint(x, y);
        if (!(hit instanceof HTMLElement) || !list.contains(hit) || !['DIV', 'LI', 'UL'].includes(hit.tagName)) continue;
        if (hit.closest('[data-testid="message-bubble-wrapper"],button,a,input,textarea,[role="button"],[role="menuitem"],[contenteditable="true"]')) continue;
        if ([...hit.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) continue;
        return { x, y };
      }
    }
    throw Error('В видимой области истории нет безопасной точки вне сообщений и кнопок.');
  });
  await chat.page.mouse.click(point.x, point.y);
  await expect(root).toBeHidden();
  await assertSameChat(chat);
}
