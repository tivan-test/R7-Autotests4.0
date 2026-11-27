import { createHash } from 'node:crypto';
import { expect, type Page, type Response } from '@playwright/test';

type StickerPack = { name: string; mainTitlePic: string; list: { smallPic: string }[] };

export function observeStickerCatalog(page: Page) {
  let catalog: Response | undefined;
  const assets = new Map<string, Response>();
  const fingerprints = new Map<string, Promise<string>>();
  function receive(reply: Response) {
    const request = reply.request();
    if (request.method() !== 'GET' || !reply.ok()) return;
    const url = new URL(reply.url());
    if (url.pathname.replace(/\/$/, '') === '/api/v2/stickers') catalog = reply;
    if (['xhr', 'fetch', 'image'].includes(request.resourceType())) assets.set(url.href, reply);
  }
  page.on('response', receive);
  return {
    dispose: () => page.off('response', receive),
    async packs() {
      await expect.poll(() => Boolean(catalog), { message: 'Клиент получил каталог наборов стикеров' }).toBe(true);
      const data = (await catalog!.json()).data?.stickers as StickerPack[] | undefined;
      if (!Array.isArray(data)) throw Error('Ответ каталога стикеров не содержит наборов.');
      const origin = new URL(catalog!.url()).origin;
      return data.map(pack => ({
        name: pack.name.trim().toUpperCase(),
        thumbnail: new URL(pack.mainTitlePic, origin).href,
        pictures: pack.list.map(sticker => new URL(sticker.smallPic, origin).href),
      }));
    },
    fingerprint(url: string) {
      const response = assets.get(url);
      if (!response) return undefined;
      let result = fingerprints.get(url);
      if (!result) {
        result = (async () => {
          const body = await response.body().catch(() => undefined);
          if (body?.length) return createHash('sha256').update(body).digest('hex');
          // Chromium can return an empty DevTools body after the page consumed an image as a Blob.
          // Re-read only the exact observed catalog asset from the same browser page.
          return (await imageFingerprints(page, [url]))[0];
        })().catch(() => '').then(hash => {
          if (!hash) fingerprints.delete(url);
          return hash;
        });
        fingerprints.set(url, result);
      }
      return result;
    },
  };
}

export async function imageFingerprints(page: Page, sources: string[]) {
  const payloads = await page.evaluate(urls => Promise.all(urls.map(async url => {
    try {
      const response = await fetch(url);
      if (!response.ok) return '';
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch {
      // A virtualized row may have revoked its blob while scrolling.
      return '';
    }
  })), sources);
  return payloads.map(payload => payload && createHash('sha256').update(Buffer.from(payload, 'base64')).digest('hex'));
}
