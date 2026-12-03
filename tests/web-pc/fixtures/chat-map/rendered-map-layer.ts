import type { Page } from '@playwright/test';

export function mapApplication(page: Page) {
  return page.getByRole('application', { name: /^(?:Карта|Map)(?:[·\s]|$)/i }).filter({ visible: true });
}

export async function renderedMapLayer(page: Page) {
  const application = mapApplication(page);
  return application.evaluateAll(async scopes => {
    if (scopes.length !== 1) return { rendered: false, scopes: scopes.length, layers: [] };
    const scope = scopes[0];
    const observations: { width: number; height: number; rendered: boolean;
      cells: { opaque: number; colors: number }[]; readable: boolean }[] = [];
    for (const layer of scope.querySelectorAll('canvas')) {
      const bounds = layer.getBoundingClientRect();
      const left = Math.max(0, bounds.left), right = Math.min(innerWidth, bounds.right);
      const top = Math.max(0, bounds.top), bottom = Math.min(innerHeight, bounds.bottom);
      if (!layer.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
          right - left <= 100 || bottom - top <= 100 || !layer.width || !layer.height ||
          layer.width * layer.height > 16_777_216) continue;
      const observation = { width: layer.width, height: layer.height, rendered: false,
        cells: [] as { opaque: number; colors: number }[], readable: false };
      observations.push(observation);
      const snapshot = new Image();
      let timer: number | undefined;
      try {
        // Read a native bitmap without changing the map's rendering context or its pixels.
        snapshot.src = layer.toDataURL();
        const decoded = await Promise.race([
          snapshot.decode().then(() => true, () => false),
          new Promise<boolean>(resolve => { timer = window.setTimeout(() => resolve(false), 1000); }),
        ]);
        if (!decoded || !layer.isConnected || !scope.contains(layer) ||
            !layer.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
            snapshot.naturalWidth !== layer.width || snapshot.naturalHeight !== layer.height) continue;
        const current = layer.getBoundingClientRect();
        if (current.x !== bounds.x || current.y !== bounds.y || current.width !== bounds.width ||
            current.height !== bounds.height) continue;
        const copy = document.createElement('canvas');
        copy.width = snapshot.naturalWidth; copy.height = snapshot.naturalHeight;
        const context = copy.getContext('2d');
        if (!context) continue;
        context.drawImage(snapshot, 0, 0);
        const rgba = context.getImageData(0, 0, copy.width, copy.height).data;
        observation.readable = true;
        for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
          const colors = new Set<number>();
          let opaque = 0;
          for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
            const screenX = left + (right - left) * (column + (x + .5) / 24) / 3;
            const screenY = top + (bottom - top) * (row + (y + .5) / 24) / 3;
            // Count only exposed pixels. A covered layer or a clipped ancestor is not a visible map.
            if (document.elementFromPoint(screenX, screenY) !== layer) continue;
            const pixelX = Math.min(copy.width - 1, Math.floor((screenX - bounds.left) * copy.width / bounds.width));
            const pixelY = Math.min(copy.height - 1, Math.floor((screenY - bounds.top) * copy.height / bounds.height));
            const offset = 4 * (pixelY * copy.width + pixelX);
            if (rgba[offset + 3] < 128) continue;
            opaque++;
            colors.add((rgba[offset] << 16) | (rgba[offset + 1] << 8) | rgba[offset + 2]);
          }
          observation.cells.push({ opaque, colors: colors.size });
        }
        // At this fixed urban landmark the observed loading layer has 5–6 colours per cell,
        // and the rendered map has 61–114. A blank layer or a single icon cannot satisfy this.
        // This checks the cartographic layer; URL/DMS checks remain separate; the retained PNG supports visual review.
        observation.rendered = observation.cells.filter(cell => cell.opaque >= 288 && cell.colors >= 16).length >= 4;
      } catch { /* An unreadable or tainted bitmap cannot prove that the layer was rendered. */ }
      finally {
        window.clearTimeout(timer);
        snapshot.src = '';
      }
    }
    return { rendered: observations.some(layer => layer.rendered), scopes: scopes.length, layers: observations };
  });
}
