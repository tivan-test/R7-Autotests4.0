import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../../../chat';
import { inspectPacks, stickerPicker, visibleStickerSets } from '../../../message-composer/sticker-picker';
import { messageIds, readHistory } from '../../../chat-dialogs/empty-draft';
import { confirmedMessage, observeOwnSends } from '../../../chat-map/confirmed-message';

// The picker supplies a 256 px thumbnail, while messages display the 512 px original.
function distance(first:string,second:string) {
  const left=Buffer.from(first,'base64'),right=Buffer.from(second,'base64');
  if(left.length!==right.length || left.length!==32*32*4) throw Error('Неверные размеры снимка стикера.');
  let difference=0;
  for(let i=0;i<left.length;i+=4) {
    for(let c=0;c<3;c++) difference+=Math.abs(left[i+c]*left[i+3]/255-right[i+c]*right[i+3]/255);
    difference+=Math.abs(left[i+3]-right[i+3]);
  }
  return difference/left.length;
}
function pixels(img:HTMLImageElement) {
  const c=document.createElement('canvas');
  c.width=32;c.height=32;
  const ctx=c.getContext('2d')!;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,0,0,32,32);
  return btoa(String.fromCharCode(...ctx.getImageData(0,0,32,32).data));
}
export async function stickerImage(row: Locator, key: string) {
  // Техдолг: img.sticker__TVl8e; проверен: уникален и работает; изображение MessageFragmentSticker.
  const image=row.locator('img.sticker__TVl8e').filter({visible:true});
  await expect(image).toHaveCount(1);
  await expect.poll(()=>image.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const sample=JSON.parse(key) as {drawing:string;others:string[]};
  const current=await image.evaluate(pixels);
  const selected=distance(current,sample.drawing);
  const others=sample.others.map(other=>distance(current,other));
  const nearestOther=Math.min(...others);
  if(process.env.R7_DRAFT_EVIDENCE) console.log('W08_WRITE_DOM '+JSON.stringify({stickerComparison:{selected,nearestOther,options:others.length}}));
  expect(others.length).toBeGreaterThan(0);
  expect(selected).toBeLessThanOrEqual(.75);
  expect(nearestOther).toBeGreaterThan(Math.max(.75,8*selected));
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
          const candidates=[...row.querySelectorAll<HTMLImageElement>('button img')].filter(other=>other!==img && other.complete && other.naturalWidth>0);
          return {x,y,src:img.currentSrc,others:[...new Set(candidates.map(other=>other.currentSrc))]};
        }
        throw Error('В видимом наборе отсутствует загруженное изображение.');
      }, name);
      const choice=await sample();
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
      const identity = confirmedMessage(chat, transport);
      return { key, identity, async press() {
        const point = await sample();
        expect(point.src===choice.src).toBe(true);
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
