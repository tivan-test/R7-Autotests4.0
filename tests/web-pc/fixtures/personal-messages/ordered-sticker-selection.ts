import { expect, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../chat';
import { stickerPicker } from '../message-composer/sticker-picker';
import { confirmedMessage, observeOwnSends } from '../chat-map/confirmed-message';
import { stickerImage } from './revisions/ced2697c23d8abcc/sent-sticker';

export async function withOrderedStickers(page: Page,testInfo:TestInfo,
  body:(f:{ select(name:string):Promise<{key:string;identity:ReturnType<typeof confirmedMessage>;press():Promise<void>}> }) => Promise<void>) {
  const transport=observeOwnSends(page);
  const chat=await openPeerChat(page);
  const picker=stickerPicker(chat);
  const sent: { name: string; identity: ReturnType<typeof confirmedMessage> }[] = [];
  await withTestCleanup({page,testInfo,cleanup:async()=>{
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
          const candidates=[...row.querySelectorAll<HTMLImageElement>('button img')].filter(other=>other!==img && other.complete && other.naturalWidth>0);
          return {x,y,src:img.currentSrc,others:[...new Set(candidates.map(other=>other.currentSrc))]};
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
      const drawings=await picker.root.evaluate((panel,sources)=>{
        const nodes=[...panel.querySelectorAll('img')];
        return sources.map(src=>{
          const img=nodes.find(node=>(node as HTMLImageElement).currentSrc===src) as HTMLImageElement;
          const c=document.createElement('canvas');c.width=32;c.height=32;
          const ctx=c.getContext('2d')!;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,32,32);
          return btoa(String.fromCharCode(...ctx.getImageData(0,0,32,32).data));
        });
      },[choice.src,...choice.others]);
      const key=JSON.stringify({drawing:drawings[0],others:[...new Set(drawings.slice(1))].filter(other=>other!==drawings[0])});
      const identity=confirmedMessage(chat,transport);
      return {key,identity,async press() {
        const point=await sample();
        if(!point || point.src!==choice.src) throw Error('Картинка стикера сменилась перед нажатием.');
        sent.push({ name, identity });
        await identity.send(()=>page.mouse.click(point.x,point.y));
        const row=await identity.identify();
        await expect(row).toHaveAttribute('data-option','sticker');
        await stickerImage(row,key);
      }};
  }}));
}
