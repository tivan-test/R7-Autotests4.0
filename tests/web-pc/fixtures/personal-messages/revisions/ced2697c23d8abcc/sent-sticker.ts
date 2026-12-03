import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../../../chat';
import { inspectPacks, stickerPicker, visibleStickerSets } from '../../../message-composer/sticker-picker';
import { messageIds, readHistory } from '../../../chat-dialogs/empty-draft';
import { confirmedMessage, observeOwnSends } from '../../../chat-map/confirmed-message';

import { expectStickerDrawing, prepareStickerDrawing } from '../../sticker-drawing';

export async function stickerImage(row: Locator, key: string) {
  // Техдолг: img.sticker__TVl8e; проверен: уникален и работает; изображение MessageFragmentSticker.
  const image = row.locator('img.sticker__TVl8e').filter({ visible: true });
  await expectStickerDrawing(image, key);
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
  const observations: Awaited<ReturnType<typeof prepareStickerDrawing>>[] = [];
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    for (const observation of observations) await observation.dispose().catch(() => {});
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
          return { src: img.currentSrc };
        }
        throw Error('В видимом наборе отсутствует загруженное изображение.');
      }, name);
      const choice=await sample();
      const observation = await prepareStickerDrawing(picker.root, picker.stickers, name, choice.src, true);
      observations.push(observation);
      const key = observation.key;
      const identity = confirmedMessage(chat, transport);
      return { key, identity, async press() {
        const point = await observation.point();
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
