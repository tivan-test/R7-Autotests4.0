import { createHash } from 'node:crypto';
import { expect, type Locator } from '@playwright/test';

type Drawing = { width: number; height: number; pixels: string; visual: string; comparison: string };
const hash = (value: string) => createHash('sha256').update(Buffer.from(value, 'base64')).digest('hex');

// Read the decoded full-size image, not its URL, compressed bytes or a differently scaled thumbnail.
export async function stickerDrawing(image: Locator): Promise<string> {
  await expect(image).toHaveCount(1);
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(node => {
    const img = node as HTMLImageElement;
    return img.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
  }), { message: 'Полноразмерный рисунок стикера декодирован' }).toBe(true);
  return encodeDrawing(await image.evaluate(decodedPixels));
}

function decodedPixels(node: Element) {
  const img = node as HTMLImageElement;
  const width = img.naturalWidth, height = img.naturalHeight;
  if (!img.complete || !width || !height || width * height > 4_194_304) throw Error('Некорректный размер рисунка стикера.');
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  // Decode 1:1 only. Native downsampling differs between Chromium, Firefox and WebKit.
  context.drawImage(img, 0, 0);
  const rgba = context.getImageData(0, 0, width, height).data;
  const pixels = new Uint8ClampedArray(rgba.length);
  let visible = false, varied = false;
  for (let i = 0; i < rgba.length; i += 4) {
    visible ||= rgba[i + 3] > 0;
    for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(rgba[i + c] * rgba[i + 3] / 255);
    pixels[i + 3] = rgba[i + 3];
    if (i && (pixels[i] !== pixels[0] || pixels[i + 1] !== pixels[1] || pixels[i + 2] !== pixels[2] || pixels[i + 3] !== pixels[3])) varied = true;
  }
  if (!visible || !varied) throw Error('Вместо рисунка стикера получен пустой или одноцветный слой.');
  function encode(bytes: Uint8ClampedArray) {
    let value = '';
    for (let i = 0; i < bytes.length; i += 16_384) value += String.fromCharCode(...bytes.subarray(i, i + 16_384));
    return btoa(value);
  }
  function areaSample(size: number) {
    const scale = Math.min(size / width, size / height);
    const offsetX = (size - width * scale) / 2, offsetY = (size - height * scale) / 2;
    const result = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const left = Math.max(0, (x - offsetX) / scale), right = Math.min(width, (x + 1 - offsetX) / scale);
      const top = Math.max(0, (y - offsetY) / scale), bottom = Math.min(height, (y + 1 - offsetY) / scale);
      const sums = [0, 0, 0, 0];
      for (let sy = Math.floor(top); sy < Math.ceil(bottom); sy++) for (let sx = Math.floor(left); sx < Math.ceil(right); sx++) {
        const area = Math.max(0, Math.min(right, sx + 1) - Math.max(left, sx)) *
          Math.max(0, Math.min(bottom, sy + 1) - Math.max(top, sy));
        const i = (sy * width + sx) * 4, alpha = rgba[i + 3];
        for (let c = 0; c < 3; c++) sums[c] += rgba[i + c] * alpha / 255 * area;
        sums[3] += alpha * area;
      }
      // Fractional edge coverage and transparent letterboxing use the whole output pixel area.
      for (let c = 0; c < 4; c++) result[(y * size + x) * 4 + c] = Math.round(sums[c] * scale * scale);
    }
    let visible = false, varied = false;
    for (let i = 0; i < result.length; i += 4) {
      visible ||= result[i + 3] > 0;
      if (i && (result[i] !== result[0] || result[i + 1] !== result[1] || result[i + 2] !== result[2] || result[i + 3] !== result[3])) varied = true;
    }
    if (!visible || !varied) throw Error('Уменьшенный образец не содержит различимого рисунка стикера.');
    return encode(result);
  }
  return { width, height, pixels: encode(pixels), visual: areaSample(128), comparison: areaSample(32) };
}

function encodeDrawing(data: ReturnType<typeof decodedPixels>) {
  return JSON.stringify({ width: data.width, height: data.height, pixels: hash(data.pixels), visual: data.visual, comparison: data.comparison } satisfies Drawing);
}

export function matchesStickerThumbnail(thumbnail: string, full: string) {
  const a = Buffer.from((JSON.parse(thumbnail) as Drawing).comparison, 'base64');
  const b = Buffer.from((JSON.parse(full) as Drawing).comparison, 'base64');
  if (a.length !== 32 * 32 * 4 || a.length !== b.length) throw Error('Нет декодированных образцов миниатюры и увеличения.');
  let difference = 0;
  // Both samples already contain one premultiplication of decoded RGBA.
  for (let i = 0; i < a.length; i++) difference += Math.abs(a[i] - b[i]);
  // Retain the previous absolute thumbnail tolerance; only the unrelated-neighbor ratio was removed.
  return difference / a.length <= .75;
}

export function differentStickerDrawings(first: string, second: string) {
  const left = JSON.parse(first) as Drawing, right = JSON.parse(second) as Drawing;
  const a = Buffer.from(left.visual, 'base64'), b = Buffer.from(right.visual, 'base64');
  if (a.length !== 128 * 128 * 4 || b.length !== a.length) throw Error('Нет подтверждённых видимых рисунков стикеров.');
  let different = 0;
  for (let i = 0; i < a.length; i += 4) {
    const delta = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]);
    if (delta >= 32) different++;
  }
  // Conservative evidence of a visible detail: at least 1% of the common grid, not a byte/hash difference.
  // This is only the distinction criterion; matching the selected full-size image remains pixel-exact.
  return different >= Math.ceil(128 * 128 * .01);
}

export async function expectStickerDrawing(image: Locator, key: string) {
  const actual = await stickerDrawing(image), wanted = JSON.parse(key) as Drawing;
  const found = JSON.parse(actual) as Drawing;
  // Boolean diagnostics never print private image pixels, resource URLs or message IDs.
  expect(found.width === wanted.width && found.height === wanted.height && found.pixels === wanted.pixels,
    'В сообщении показан именно выбранный полноразмерный рисунок').toBe(true);
}

export async function prepareStickerDrawing(root: Locator, neutral: Locator, name: string, src: string, requireNeighbors: boolean) {
  const page = root.page();
  // Техдолг: #zoom-wrapper; проверен: уникален и работает; portal-root штатного увеличения StickerPreview.
  const portal = page.locator('#zoom-wrapper');
  // Техдолг: .zoomedContent__krcA0; проверен: уникален и работает; отдельный mounted контейнер StickerPreview.
  const previews = portal.locator('.zoomedContent__krcA0');
  await neutral.hover();
  await expect(previews).toHaveCount(0);
  if (requireNeighbors) {
    await expect.poll(() => root.evaluate((panel, choice) => {
      const visible = (img: HTMLImageElement) => {
        const button = img.closest('button'), rect = img.getBoundingClientRect();
        return !!button && img.complete && img.naturalWidth > 0 && rect.width > 0 && rect.height > 0 &&
          button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      };
      const selected = [...panel.querySelectorAll<HTMLImageElement>('button img')].filter(img => {
        let group = img.closest('button')?.parentElement?.parentElement?.previousElementSibling;
        while (group && (group.querySelector('button,img') || !group.textContent?.trim())) group = group.previousElementSibling;
        return img.currentSrc === choice.src && visible(img) && group?.textContent?.trim().toUpperCase() === choice.name;
      });
      if (selected.length !== 1) return false;
      const row = selected[0].closest('button')?.parentElement?.parentElement;
      return !!row && [...row.querySelectorAll<HTMLImageElement>('button img')].some(img => img !== selected[0] && visible(img));
    }, { src, name }), { message: 'Выбранная миниатюра и соседний вариант загрузились до фиксации образцов' }).toBe(true);
  }
  // An object handle retains read-only DOM identities; all actions remain real mouse/locator actions.
  const binding = await root.evaluateHandle((panel, choice) => {
    const visible = (img: HTMLImageElement) => {
      const button = img.closest('button'), rect = img.getBoundingClientRect();
      return !!button && img.complete && img.naturalWidth > 0 && rect.width > 0 && rect.height > 0 &&
        button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    };
    const matches = [...panel.querySelectorAll<HTMLImageElement>('button img')].filter(img => {
      let group = img.closest('button')?.parentElement?.parentElement?.previousElementSibling;
      while (group && (group.querySelector('button,img') || !group.textContent?.trim())) group = group.previousElementSibling;
      return img.currentSrc === choice.src && visible(img) && group?.textContent?.trim().toUpperCase() === choice.name;
    });
    if (matches.length !== 1) throw Error('Выбранная миниатюра не подтверждена однозначно.');
    const image = matches[0], row = image.closest('button')!.parentElement!.parentElement!;
    let group = row.previousElementSibling;
    while (group && (group.querySelector('button,img') || !group.textContent?.trim())) group = group.previousElementSibling;
    if (group?.textContent?.trim().toUpperCase() !== choice.name) throw Error('Миниатюра принадлежит другому набору.');
    const neighbors = [...row.querySelectorAll<HTMLImageElement>('button img')].filter(img => img !== image && visible(img));
    return { panel, row, group, name: choice.name, items: [image, ...neighbors].map(img => ({ image: img, button: img.closest('button')!, src: img.currentSrc })) };
  }, { name, src });
  const point = (index: number, hoverAt?: { x: number; y: number }) => binding.evaluate((bound, { index, hoverAt }) => {
    const item = bound.items[index];
    let group = bound.row.previousElementSibling;
    while (group && (group.querySelector('button,img') || !group.textContent?.trim())) group = group.previousElementSibling;
    if (!item || !bound.panel.isConnected || !bound.panel.contains(item.button) || !item.button.contains(item.image) ||
      item.button.parentElement?.parentElement !== bound.row || group !== bound.group || group?.textContent?.trim().toUpperCase() !== bound.name ||
      item.image.currentSrc !== item.src || !item.image.complete || !item.image.naturalWidth) throw Error('Выбранная позиция стикера изменилась.');
    const rect = item.image.getBoundingClientRect(), x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    if (!rect.width || !rect.height || !item.button.contains(document.elementFromPoint(x, y))) throw Error('Выбранная картинка стикера недоступна для наведения.');
    if (hoverAt && !item.button.contains(document.elementFromPoint(hoverAt.x, hoverAt.y))) throw Error('Строка стикеров сместилась под фактической точкой наведения.');
    return { x, y };
  }, { index, hoverAt });
  const capture = async (index: number) => {
    await neutral.hover();
    // Hidden old content remains mounted for 300 ms. It must leave the DOM before a new hover.
    await expect(previews).toHaveCount(0);
    const target = await point(index);
    // Read the same bound image; no action is performed through this identity handle.
    const thumbnail = await binding.evaluateHandle((bound, index) => bound.items[index].image, index);
    let small: string;
    try { small = encodeDrawing(await thumbnail.evaluate(decodedPixels)); }
    finally { await thumbnail.dispose(); }
    await page.mouse.move(target.x, target.y);
    await point(index, target);
    await expect(previews).toHaveCount(1);
    await expect(previews).toHaveClass(/\bvisible__mPUb5\b/);
    // Техдолг: img.sticker__qGJy1; проверен: уникален и работает; полноразмерный Sticker внутри нового hover-preview.
    const image = previews.locator('img.sticker__qGJy1');
    await point(index, target);
    const drawing = await stickerDrawing(image);
    await point(index, target);
    expect(matchesStickerThumbnail(small, drawing), 'Увеличение соответствует видимой картинке выбранной кнопки').toBe(true);
    return drawing;
  };
  try {
    const key = await capture(0);
    if (requireNeighbors) {
      const size = await binding.evaluate(bound => bound.items.length);
      expect(size, 'До отправки видны загруженные соседние варианты того же набора').toBeGreaterThan(1);
      for (let index = 1; index < size; index++) {
        expect(differentStickerDrawings(key, await capture(index)), 'Выбранный рисунок отличается от соседнего варианта').toBe(true);
      }
      expect(await capture(0) === key, 'После соседей выбран исходный неизменный рисунок').toBe(true);
    }
    return { key, point: () => point(0), dispose: () => binding.dispose() };
  } catch (error) { await binding.dispose(); throw error; }
}
