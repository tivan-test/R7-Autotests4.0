import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../chat';
import { inspectPacks, stickerPicker, visibleStickerSets } from '../message-composer/sticker-picker';
import { messageIds, readHistory } from '../chat-dialogs/empty-draft';
import { confirmedMessage, observeOwnSends } from '../chat-map/confirmed-message';

async function imageKey(image: Locator) {
  return image.evaluate(node => {
    const img = node as HTMLImageElement;
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) throw Error('Изображение стикера не загрузилось.');
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 32, 32);
    return c.toDataURL();
  });
}

export async function stickerImage(row: Locator, key: string) {
  // Техдолг: img.sticker__TVl8e; проверен: уникален и работает; изображение MessageFragmentSticker.
  const image = row.locator('img.sticker__TVl8e').filter({ visible: true });
  await expect(image).toHaveCount(1);
  await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await imageKey(image) === key).toBe(true);
}

export async function withStickers(page: Page, testInfo: TestInfo, initial: string,
  body: (f: { chat: Awaited<ReturnType<typeof openPeerChat>>; picker: ReturnType<typeof stickerPicker>;
    packs: Awaited<ReturnType<typeof inspectPacks>>; before: string[];
    select(name: string): Promise<{ press(): Promise<void>; key: string; identity: Awaited<ReturnType<typeof confirmedMessage>> }> }) => Promise<void>) {
  const transport = observeOwnSends(page);
  const chat = await openPeerChat(page);
  const before = await readHistory(chat);
  const picker = stickerPicker(chat);
  const sent: Awaited<ReturnType<typeof confirmedMessage>>[] = [];
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await picker.root.isVisible()) await chat.input.click();
    try {
      for (const identity of sent.reverse()) await identity.cleanup();
    } finally {
      if (initial && (await chat.input.innerText()).trim() === initial) await chat.input.fill('');
      await expect(chat.input).toHaveText('');
    }
  } }, async () => {
    if (initial) await chat.input.fill(initial);
    await picker.openSmiles(); await picker.stickers.click();
    const packs = await inspectPacks(picker);
    await packs.restoreFirstPack();
    await body({ chat, picker, before, packs, async select(name) {
      if (!(await picker.root.isVisible())) { await picker.openSmiles(); await picker.stickers.click(); }
      await packs.choose(name);
      await expect.poll(() => visibleStickerSets(picker.tabs).then(list => list.some(it => it.name.toUpperCase() === name && it.pictures > 0))).toBe(true);
      const sample = () => picker.root.evaluate((root, label) => {
        for (const img of root.querySelectorAll<HTMLImageElement>('button img')) {
          const button = img.closest('button');
          const row = button?.parentElement?.parentElement;
          const bounds = img.getBoundingClientRect();
          const x = bounds.left + bounds.width / 2, y = bounds.top + bounds.height / 2;
          if (!row || !img.complete || !img.naturalWidth || !button?.contains(document.elementFromPoint(x, y))) continue;
          let group = row.previousElementSibling;
          while (group && (group.querySelector('button, img') || !group.textContent?.trim())) group = group.previousElementSibling;
          if (group?.textContent?.trim().toUpperCase() !== label) continue;
          const c = document.createElement('canvas');
          c.width = 32; c.height = 32;
          c.getContext('2d')!.drawImage(img, 0, 0, 32, 32);
          return { x, y, key: c.toDataURL() };
        }
        throw Error('В видимом наборе отсутствует загруженное изображение.');
      }, name);
      const { key } = await sample();
      const identity = confirmedMessage(chat, transport);
      return { key, identity, async press() {
        const point = await sample();
        expect(point.key === key).toBe(true);
        sent.push(identity);
        await identity.send(() => page.mouse.click(point.x, point.y));
        const row = await identity.identify();
        await expect(row).toHaveAttribute('data-option', 'sticker');
        await stickerImage(row, key);
      } };
    } });
  });
}

export { messageIds };
