import { expect, type Locator } from '@playwright/test';
import { type PeerChat } from '../chat';
import { closePanel, visibleStickerSets } from './sticker-panel';

export { closePanel, visibleStickerSets };

export function stickerPicker(chat: PeerChat) {
  // Техдолг: .root__aH6Fj; проверен: уникален и работает; контейнер из map-sticker-ui.json, нужен testid.
  const root = chat.page.locator('.root__aH6Fj').filter({ visible: true });
  const tabs = root.getByTestId('tabs');
  // data-state находится на tabs-tab, текст может быть оформлен дочерним узлом.
  const stickers = tabs.getByTestId('tabs-tab').filter({ hasText: /^Стикеры$/ });
  const smiles = tabs.getByTestId('tabs-tab').filter({ hasText: /^Смайлики$/ });
  const toggle = chat.page.getByTestId('chat-main').getByTestId('chat-keyboard-sticker-button');
  return { root, tabs, toggle, stickers, smiles, async openSmiles() {
    await toggle.click();
    await expect(root).toBeVisible();
    await expect(stickers).toBeVisible();
    if (await smiles.getAttribute('data-state') !== 'active') await smiles.click();
    await expect(smiles).toHaveAttribute('data-state', 'active');
  } };
}

function footer(root: Locator) {
  // Техдолг: li.item__yxM1H; проверен: уникален и работает; элементы нижней полосы из map-sticker-ui.json.
  return root.locator('li.item__yxM1H').filter({ visible: true });
}

async function thumbnailSources(root: Locator) {
  return footer(root).evaluateAll(items => items.map(item => {
    const image = item.querySelector('img');
    if (item.parentElement?.tagName !== 'UL' || !image?.currentSrc || item.querySelector('button')) {
      throw Error('Миниатюра набора не опознана в нижней полосе.');
    }
    return { src: image.currentSrc, selected: item.classList.contains('active__DMDTY') };
  }));
}

async function clickSource(root: Locator, src: string) {
  const point = await footer(root).evaluateAll((items, src) => {
    const matches = items.filter(item => item.querySelector('img')?.currentSrc === src);
    if (matches.length !== 1) throw Error('В нижней полосе нет единственной миниатюры с сохранённой картинкой.');
    const [item] = matches;
    const rect = item.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    if (!item.contains(document.elementFromPoint(x, y))) throw Error('Миниатюра перекрыта.');
    return { x, y };
  }, src);
  await root.page().mouse.click(point.x, point.y);
}

async function topPack(tabs: Locator) {
  const sets = await visibleStickerSets(tabs);
  return sets.find(set => set.pictures >= 2)?.name.toUpperCase() ?? '';
}

// A footer image has no accessible name. Bind it to the grid it actually opens,
// then restore the initial selection before the authored click.
export async function inspectPacks(picker: ReturnType<typeof stickerPicker>) {
  const { root, tabs } = picker;
  await expect.poll(() => topPack(tabs)).not.toBe('');
  const thumbs = await thumbnailSources(root);
  const sources = new Set(thumbs.map(item => item.src));
  expect(sources.size).toBe(thumbs.length);
  const active = thumbs.filter(item => item.selected);
  expect(active).toHaveLength(1);
  const originalName = await topPack(tabs);
  const sets = new Map<string, string>([[originalName, active[0].src]]);
  let previous = originalName;
  for (const thumb of thumbs.filter(item => !item.selected)) {
    await clickSource(root, thumb.src);
    await expect.poll(async () => {
      const label = await topPack(tabs);
      return label !== '' && label !== previous;
    }).toBe(true);
    previous = await topPack(tabs);
    expect(sets.has(previous), 'Каждая миниатюра открывает свой именованный набор').toBe(false);
    sets.set(previous, thumb.src);
  }
  // The active footer mark may remain on the initial pack after footer navigation.
  // Restore the grid by scrolling its own viewport before the separate authored action.
  return {
    names: [...sets.keys()],
    async restoreFirstPack() {
      await tabs.evaluate(list => {
        const root = list.parentElement;
        const image = root?.querySelector('button img');
        let viewport = image?.parentElement;
        while (viewport && viewport !== root) {
          if (viewport.scrollHeight > viewport.clientHeight && /auto|scroll/.test(getComputedStyle(viewport).overflowY)) {
            viewport.scrollTo({ top: 0, behavior: 'instant' });
            return;
          }
          viewport = viewport.parentElement;
        }
        throw Error('Не найдена прокручиваемая сетка стикеров.');
      });
      await expect.poll(() => topPack(tabs)).toBe(originalName);
    },
    async choose(name: string) {
      const src = sets.get(name);
      if (!src) throw Error('Именованный набор отсутствует в нижней полосе.');
      await clickSource(root, src);
    },
    async selected(name: string) {
      const selected = (await thumbnailSources(root)).filter(item => item.selected);
      return selected.length === 1 && selected[0].src === sets.get(name);
    },
    current: () => topPack(tabs),
  };
}
