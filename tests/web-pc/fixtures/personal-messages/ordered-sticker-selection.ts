import { expect, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../chat';
import { stickerPicker } from '../message-composer/sticker-picker';
import { confirmedMessage, observeOwnSends } from '../chat-map/confirmed-message';
import { stickerImage } from './revisions/ced2697c23d8abcc/sent-sticker';
import { prepareStickerDrawing } from './sticker-drawing';

export async function withOrderedStickers(page: Page,testInfo:TestInfo,
  body:(f:{ select(name:string):Promise<{key:string;identity:ReturnType<typeof confirmedMessage>;press():Promise<void>}> }) => Promise<void>) {
  const transport=observeOwnSends(page);
  const chat=await openPeerChat(page);
  const picker=stickerPicker(chat);
  const sent: { name: string; identity: ReturnType<typeof confirmedMessage> }[] = [];
  const observations: Awaited<ReturnType<typeof prepareStickerDrawing>>[] = [];
  await withTestCleanup({page,testInfo,cleanup:async()=>{
    for (const observation of observations) await observation.dispose().catch(() => {});
    const failures: { operation: string; error: unknown }[] = [];
    async function attempt(operation: string, action: () => Promise<void>) {
      try { await action(); } catch (error) { failures.push({ operation, error }); }
    }
    await attempt('Закрыть панель стикеров', async () => {
      if (await picker.root.isVisible()) await chat.input.click();
    });
    for (const { name, identity } of sent.reverse()) {
      await attempt('Удалить стикер ' + name, () => identity.cleanup());
    }
    if (failures.length) throw new AggregateError(
      failures.map(({ error }) => error),
      failures.map(({ operation, error }) => operation + ': ' + String(error)).join(' | '),
    );
  }},()=>body({async select(name) {
      await chat.input.click();
      await expect(picker.root).toBeHidden();
      await picker.openSmiles();
      await picker.stickers.click();
      const viewport = (delta:number) => picker.root.evaluate((root,delta) => {
        let el=root.querySelector('button img')?.parentElement;
        while(el && el!==root) {
          if(el.scrollHeight>el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
            if(delta) el.scrollBy({top:delta,behavior:'instant'});
            else el.scrollTo({top:0,behavior:'instant'});
            return true;
          }
          el=el.parentElement;
        }
        return false;
      },delta);
      await expect.poll(()=>viewport(0)).toBe(true);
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
        return null;
      }, name);
      await expect.poll(async()=>{
        if(await sample()) return true;
        await viewport(70);
        return false;
      },{intervals:[60,100,150]}).toBe(true);
      const choice=await sample();
      if (!choice) throw Error('Не найден выбранный рисунок в именованном наборе.');
      const observation = await prepareStickerDrawing(picker.root, picker.stickers, name, choice.src, false);
      observations.push(observation);
      const key = observation.key;
      const identity=confirmedMessage(chat,transport);
      return {key,identity,async press() {
        const point = await observation.point();
        sent.push({ name, identity });
        await identity.send(()=>page.mouse.click(point.x,point.y));
        const row=await identity.identify();
        await expect(row).toHaveAttribute('data-option','sticker');
        await stickerImage(row,key);
      }};
  }}));
}
