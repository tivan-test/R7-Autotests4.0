import { expect, type Locator } from '@playwright/test';
import { dismissMenus, type PeerChat } from '../chat';

export function stickerPanel(chat: PeerChat) {
  const { page } = chat;
  const tabs = page.getByTestId('tabs').filter({
    has: page.getByTestId('tabs-tab').filter({ hasText: /^Стикеры$/ }),
  });
  return {
    tabs,
    smiles: tabs.getByTestId('tabs-tab').filter({ hasText: /^Смайлики$/ }),
    stickers: tabs.getByTestId('tabs-tab').filter({ hasText: /^Стикеры$/ }),
    toggle: page.getByTestId('chat-main').getByTestId('chat-keyboard-sticker-button'),
  };
}

export async function closePanel(chat: PeerChat, tabs: Locator) {
  await dismissMenus(chat);
  await expect(tabs).toBeHidden();
}

export async function openSmiles(chat: PeerChat) {
  const panel = stickerPanel(chat);
  await expect(panel.tabs).toBeHidden();
  await panel.toggle.click();
  await expect(panel.smiles).toBeVisible();
  await expect(panel.stickers).toBeVisible();
  if (await panel.smiles.getAttribute('data-state') !== 'active') await panel.smiles.click();
  await expect(panel.smiles).toHaveAttribute('data-state', 'active');
}

// Виртуальная сетка выводит заголовок набора и следующие за ним ряды картинок.
// В выборку входят только видимые на экране заголовки и загруженные картинки того же набора.
export function visibleStickerSets(tabs: Locator) {
  return tabs.evaluate(list => {
    const panel = list.parentElement;
    if (!panel) return [];
    const onScreen = (node: Element, target: Element) => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      return [0.25, 0.5, 0.75].some(fraction => {
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height * fraction);
        return hit !== null && target.contains(hit);
      });
    };
    const sets = new Map<string, Set<string>>();
    for (const image of panel.querySelectorAll<HTMLImageElement>('button img')) {
      const button = image.closest('button');
      const row = button?.parentElement?.parentElement;
      const grid = row?.parentElement;
      if (!button || !row || !grid || !image.complete || !image.naturalWidth || !onScreen(image, button)) continue;
      const siblings = Array.from(grid.children);
      const heading = siblings.slice(0, siblings.indexOf(row)).reverse().find(item =>
        !item.querySelector('button, img') && Boolean(item.textContent?.trim()));
      if (!heading || !onScreen(heading, heading)) continue;
      const label = heading.textContent!.trim();
      const images = sets.get(label) ?? new Set<string>();
      images.add(image.currentSrc);
      sets.set(label, images);
    }
    return [...sets].map(([name, images]) => ({ name, pictures: images.size, sources: [...images] }));
  });
}
