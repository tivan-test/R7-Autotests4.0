import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';

// The pinned Playwright dependency exports its PNG reader. Decode in the Runner, never in the provider's page.
const { PNG } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle') as {
  PNG: { sync: { read(bytes: Buffer): { width: number; height: number; data: Buffer } } };
};

export function mapApplication(page: Page) {
  return page.getByRole('application', { name: /^(?:Карта|Map)(?:[·\s]|$)/i }).filter({ visible: true });
}

export async function renderedMapLayer(page: Page) {
  const scopes = await mapApplication(page).elementHandles();
  try {
    if (scopes.length !== 1) return { rendered: false, scopes: scopes.length, layers: [] };
    const capture = await scopes[0].evaluateHandle(scope => {
      const viewport = { width: innerWidth, height: innerHeight, ratio: devicePixelRatio, x: scrollX, y: scrollY };
      if (!(scope instanceof HTMLElement)) return { scope, layers: [], viewport, clip: null };
      const layers = [...scope.querySelectorAll('canvas')].flatMap(node => {
        const box = node.getBoundingClientRect();
        const left = Math.max(0, box.left), right = Math.min(innerWidth, box.right);
        const top = Math.max(0, box.top), bottom = Math.min(innerHeight, box.bottom);
        if (!node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
            right - left <= 100 || bottom - top <= 100 || !node.width || !node.height) return [];
        const exposed = Array.from({ length: 9 * 24 * 24 }, (_, index) => {
          const cell = Math.floor(index / 576), column = cell % 3, row = Math.floor(cell / 3);
          const x = index % 24, y = Math.floor(index / 24) % 24;
          const screenX = left + (right - left) * (column + (x + .5) / 24) / 3;
          const screenY = top + (bottom - top) * (row + (y + .5) / 24) / 3;
          const stack = document.elementsFromPoint(screenX, screenY);
          return stack[0] === node && !stack.some(element => !scope.contains(element) &&
            (/^(?:CANVAS|IMG|VIDEO)$/.test(element.tagName) || getComputedStyle(element).backgroundImage !== 'none'));
        });
        return [{ node, width: node.width, height: node.height, left, right, top, bottom,
          box: { x: box.x, y: box.y, width: box.width, height: box.height }, exposed }];
      });
      const x = Math.floor(Math.min(...layers.map(layer => layer.left)));
      const y = Math.floor(Math.min(...layers.map(layer => layer.top)));
      const width = Math.ceil(Math.max(...layers.map(layer => layer.right))) - x;
      const height = Math.ceil(Math.max(...layers.map(layer => layer.bottom))) - y;
      const clip = layers.length && width * height * viewport.ratio ** 2 <= 16_777_216 ? { x, y, width, height } : null;
      return { scope, layers, viewport, clip };
    });
    try {
      const before = await capture.evaluate(state => ({ clip: state.clip, ratio: state.viewport.ratio }));
      if (!before.clip) return { rendered: false, scopes: 1, layers: [] };
      // A WebGL buffer can already be cleared while its composed frame remains visible.
      // Device scale avoids manufacturing colours through screenshot downsampling.
      const bytes = await page.screenshot({ clip: before.clip, scale: 'device', caret: 'initial', timeout: 2000 });
      const bitmap = PNG.sync.read(bytes);
      if (bitmap.width !== Math.round(before.clip.width * before.ratio) ||
          bitmap.height !== Math.round(before.clip.height * before.ratio)) return { rendered: false, scopes: 1, layers: [] };
      const after = await capture.evaluate(state => {
        if (!state.scope.isConnected || state.viewport.width !== innerWidth || state.viewport.height !== innerHeight ||
            state.viewport.ratio !== devicePixelRatio || state.viewport.x !== scrollX || state.viewport.y !== scrollY)
          return { valid: false, layers: [] };
        const layers = state.layers.map(layer => {
          const node = layer.node, current = node.getBoundingClientRect();
          const stable = node.isConnected && state.scope.contains(node) && node.width === layer.width && node.height === layer.height &&
            node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
            current.x === layer.box.x && current.y === layer.box.y && current.width === layer.box.width && current.height === layer.box.height;
          const exposed = layer.exposed.map((wasExposed, index) => {
            if (!stable || !wasExposed) return false;
            const cell = Math.floor(index / 576), column = cell % 3, row = Math.floor(cell / 3);
            const x = index % 24, y = Math.floor(index / 24) % 24;
            const screenX = layer.left + (layer.right - layer.left) * (column + (x + .5) / 24) / 3;
            const screenY = layer.top + (layer.bottom - layer.top) * (row + (y + .5) / 24) / 3;
            const stack = document.elementsFromPoint(screenX, screenY);
            return stack[0] === node && !stack.some(element => !state.scope.contains(element) &&
              (/^(?:CANVAS|IMG|VIDEO)$/.test(element.tagName) || getComputedStyle(element).backgroundImage !== 'none'));
          });
          return { width: layer.width, height: layer.height, left: layer.left, right: layer.right,
            top: layer.top, bottom: layer.bottom, stable, exposed };
        });
        return { valid: true, layers };
      });
      const layers = after.layers.map(layer => {
        const cells: { opaque: number; colors: number }[] = [];
        if (after.valid && layer.stable) for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
          const colors = new Set<number>();
          let opaque = 0;
          for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
            if (!layer.exposed[(row * 3 + column) * 576 + y * 24 + x]) continue;
            const screenX = layer.left + (layer.right - layer.left) * (column + (x + .5) / 24) / 3;
            const screenY = layer.top + (layer.bottom - layer.top) * (row + (y + .5) / 24) / 3;
            const pixelX = Math.min(bitmap.width - 1, Math.floor((screenX - before.clip!.x) * bitmap.width / before.clip!.width));
            const pixelY = Math.min(bitmap.height - 1, Math.floor((screenY - before.clip!.y) * bitmap.height / before.clip!.height));
            const offset = 4 * (pixelY * bitmap.width + pixelX), rgba = bitmap.data;
            if (rgba[offset + 3] < 128) continue;
            opaque++;
            colors.add((rgba[offset] << 16) | (rgba[offset + 1] << 8) | rgba[offset + 2]);
          }
          cells.push({ opaque, colors: colors.size });
        }
        // The observed loader has 5–6 colours per cell, the fixed urban map 61–114.
        // This verifies the layer; the existing provider, URL and DMS assertions remain separate.
        return { width: layer.width, height: layer.height, readable: true, cells,
          rendered: cells.filter(cell => cell.opaque >= 288 && cell.colors >= 16).length >= 4 };
      });
      return { rendered: layers.some(layer => layer.rendered), scopes: 1, layers };
    } catch { return { rendered: false, scopes: 1, layers: [], unavailable: true }; }
    finally { await capture.dispose(); }
  } finally { await Promise.all(scopes.map(scope => scope.dispose())); }
}
