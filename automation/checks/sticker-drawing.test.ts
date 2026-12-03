import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { stickerDrawing, differentStickerDrawings, matchesStickerThumbnail } from '../../tests/web-pc/fixtures/personal-messages/sticker-drawing';
import { stickerImage } from '../../tests/web-pc/fixtures/personal-messages/revisions/ced2697c23d8abcc/sent-sticker';

for (const [engine,type] of Object.entries({chromium,firefox,webkit})) {
  test(`STICKER-DRAWING ${engine}: a full-size selected drawing remains valid without unrelated neighbors`,async()=>{
    const browser=await type.launch();
    try {
      const page=await browser.newPage();
      await page.setContent('<section data-testid="row"><img class="sticker__TVl8e" data-testid="drawing"></section>');
      await page.getByTestId('drawing').evaluate(image=>{
        const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;
        const ctx=canvas.getContext('2d')!;ctx.fillStyle='red';ctx.fillRect(0,0,16,32);ctx.fillStyle='blue';ctx.fillRect(16,0,16,32);
        (image as HTMLImageElement).src=canvas.toDataURL();
        return btoa(String.fromCharCode(...ctx.getImageData(0,0,32,32).data));
      });
      const key = await stickerDrawing(page.getByTestId('drawing'));
      await page.getByTestId('drawing').evaluate(async image => {
        const img=image as HTMLImageElement;
        const data=await fetch(img.src).then(response=>response.blob());
        img.src=URL.createObjectURL(data); await img.decode();
      });
      expect(await stickerDrawing(page.getByTestId('drawing'))).toBe(key);
      const almost=JSON.parse(key);
      const bytes=Buffer.from(almost.visual,'base64');bytes[0]=Math.min(255,bytes[0]+1);bytes[1]=Math.min(255,bytes[1]+1);
      almost.visual=bytes.toString('base64');
      expect(differentStickerDrawings(key,JSON.stringify(almost))).toBe(false);
      await stickerImage(page.getByTestId('row'),key);
      expect(differentStickerDrawings(key, JSON.stringify({...JSON.parse(key), irrelevantNeighbors:['different']}))).toBe(false);
      await page.getByTestId('drawing').evaluate(image => {
        const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;
        const ctx=canvas.getContext('2d')!;ctx.fillStyle='green';ctx.fillRect(0,0,16,32);ctx.fillStyle='yellow';ctx.fillRect(16,0,16,32);
        (image as HTMLImageElement).src=canvas.toDataURL();
      });
      const second = await stickerDrawing(page.getByTestId('drawing'));
      expect(differentStickerDrawings(key,second)).toBe(true);
      expect(matchesStickerThumbnail(key,second)).toBe(false);
      expect(await stickerImage(page.getByTestId('row'),key).catch(error=>error)).toBeInstanceOf(Error);
      await stickerImage(page.getByTestId('row'),second);
      await page.getByTestId('drawing').evaluate(image=>{
        const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;
        (image as HTMLImageElement).src=canvas.toDataURL();
      });
      expect(await stickerDrawing(page.getByTestId('drawing')).catch(error=>error)).toBeInstanceOf(Error);
      for (const pattern of ['faint-pixel', 'fine-checker']) {
        await page.getByTestId('drawing').evaluate((image, pattern) => {
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
          const context = canvas.getContext('2d')!, data = context.createImageData(256, 256);
          if (pattern === 'faint-pixel') data.data.set([255, 0, 0, 8], (31 * 256 + 21) * 4);
          else for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
            const value = (x + y) % 2 ? 255 : 0; data.data.set([value, value, value, 255], (y * 256 + x) * 4);
          }
          context.putImageData(data, 0, 0); (image as HTMLImageElement).src = canvas.toDataURL();
        }, pattern);
        expect(await stickerDrawing(page.getByTestId('drawing')).catch(error => error)).toBeInstanceOf(Error);
      }
    } finally {await browser.close();}
  });
}

for (const [engine,type] of Object.entries({chromium,firefox,webkit})) {
  test(`STICKER-THUMBNAIL ${engine}: the same 256px thumbnail matches its 512px full image`,async()=>{
    const browser=await type.launch();
    try {
      const page=await browser.newPage();
      await page.setContent('<img data-testid="small" style="width:128px"><img data-testid="full" style="width:128px">');
      await page.evaluate(async()=>{
        const full=document.createElement('canvas');full.width=512;full.height=512;
        const ctx=full.getContext('2d')!;ctx.fillStyle='purple';ctx.beginPath();ctx.arc(256,256,180,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='pink';ctx.beginPath();ctx.arc(210,205,31,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='white';ctx.fillRect(200,340,125,30);
        const small=document.createElement('canvas');small.width=256;small.height=256;
        const scaled=small.getContext('2d')!;scaled.imageSmoothingQuality='high';scaled.drawImage(full,0,0,256,256);
        const a=document.querySelector<HTMLImageElement>('[data-testid="small"]')!,b=document.querySelector<HTMLImageElement>('[data-testid="full"]')!;
        a.src=small.toDataURL();b.src=full.toDataURL();await Promise.all([a.decode(),b.decode()]);
      });
      const small=await stickerDrawing(page.getByTestId('small')),full=await stickerDrawing(page.getByTestId('full'));
      expect(matchesStickerThumbnail(small,full)).toBe(true);
      // Exact 2x2 reduction of a detailed, non-square image: native interpolation must not
      // change the verdict. Fractional 32px bins and transparent letterboxing are exercised.
      await page.evaluate(async () => {
        const w = 514, h = 386;
        const full = document.createElement('canvas'); full.width = w; full.height = h;
        const context = full.getContext('2d')!, data = context.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const color = Math.sin(x * .027) + Math.cos(y * .036) > .3 || Math.floor((x + y * 1.14) / 8) % 2 === 0 ? 25 : 244;
          data.data.set([color, color, color, x < 20 || y < 20 ? 0 : 192], i);
        }
        context.putImageData(data, 0, 0);
        const small = document.createElement('canvas'); small.width = w / 2; small.height = h / 2;
        const target = small.getContext('2d')!, reduced = target.createImageData(w / 2, h / 2);
        for (let y = 0; y < h / 2; y++) for (let x = 0; x < w / 2; x++) {
          const sums = [0, 0, 0, 0];
          for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) {
            const i = ((y * 2 + yy) * w + x * 2 + xx) * 4, alpha = data.data[i + 3];
            for (let c = 0; c < 3; c++) sums[c] += data.data[i + c] * alpha;
            sums[3] += alpha;
          }
          const i = (y * w / 2 + x) * 4;
          for (let c = 0; c < 3; c++) reduced.data[i + c] = sums[3] ? Math.round(sums[c] / sums[3]) : 0;
          reduced.data[i + 3] = Math.round(sums[3] / 4);
        }
        target.putImageData(reduced, 0, 0);
        const a = document.querySelector<HTMLImageElement>('[data-testid="small"]')!, b = document.querySelector<HTMLImageElement>('[data-testid="full"]')!;
        a.src = small.toDataURL(); b.src = full.toDataURL(); await Promise.all([a.decode(), b.decode()]);
      });
      expect(matchesStickerThumbnail(await stickerDrawing(page.getByTestId('small')), await stickerDrawing(page.getByTestId('full')))).toBe(true);
    } finally {await browser.close();}
  });
}
