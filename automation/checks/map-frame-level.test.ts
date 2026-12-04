import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { readMapFrame } from '../../tests/web-pc/fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

const center = { lat: 55.751244, lon: 37.618423 };
function tiles(zoom: number, activeZoom: number, incomplete = false) {
  const scale = 2 ** zoom, x = (center.lon + 180) / 360 * scale;
  const y = (1 - Math.asinh(Math.tan(center.lat * Math.PI / 180)) / Math.PI) / 2 * scale;
  const size = 512 * 2 ** (activeZoom - zoom);
  return (incomplete ? [0, 1] : [-1, 0, 1]).flatMap(dy => [-1, 0, 1].map(dx => {
    const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy;
    return `<img class="leaflet-tile-loaded" alt="" style="position:absolute;left:${350 + (tx - x) * size}px;top:${220 + (ty - y) * size}px;width:${size}px;height:${size}px" src="/tiles/${zoom}/${tx}/${ty}.png">`;
  })).join('');
}
function level(zoom: number, activeZoom: number, priority: number, incomplete = false, hidden = false, empty = false) {
  return `<div class="leaflet-tile-container leaflet-zoom-animated" data-zoom="${zoom}" style="position:absolute;inset:0;z-index:${priority};opacity:${hidden ? 0 : 1}">${empty ? '' : tiles(zoom, activeZoom, incomplete)}</div>`;
}

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  for (const mode of ['zoom-in', 'zoom-out', 'incomplete', 'ambiguous', 'hidden', 'empty'] as const) {
    test(`MAP-LEVEL ${engine}: ${mode} uses one current level without old-tile fallback`, async () => {
      const current = mode === 'zoom-out' ? 12 : 13, old = current === 13 ? 12 : 13;
      const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
        const path = new URL(request.url).pathname;
        if (path.startsWith('/tiles/')) return new Response(
          `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect height="512" width="512" fill="${path.startsWith('/tiles/' + current + '/') ? 'blue' : 'red'}"/></svg>`,
          { headers: { 'content-type': 'image/svg+xml' } });
        return new Response(`<section id="map" style="position:relative;width:700px;height:440px;overflow:hidden">
          <div class="leaflet-tile-pane" style="position:absolute;inset:0"><div class="leaflet-layer" style="position:absolute;inset:0">
          ${level(old, current, mode === 'ambiguous' ? 18 : 17)}${level(current, current, 18, mode === 'incomplete', mode === 'hidden', mode === 'empty')}
          </div></div></section>`, { headers: { 'content-type': 'text/html' } });
      }});
      const browser = await browserType.launch();
      try {
        const page = await browser.newPage();
        await page.goto(server.url.href);
        const map = page.locator('#map');
        const topZoom = await map.evaluate(el => {
          const r = el.getBoundingClientRect();
          const image = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            .find((node): node is HTMLImageElement => node instanceof HTMLImageElement);
          if (!image) throw Error('The synthetic decoded base tile is absent.');
          return Number(new URL(image.src).pathname.split('/')[2]);
        });
        // Opacity does not remove a decoded tile from hit testing; an empty level has no hit.
        expect(topZoom).toBe(mode === 'empty' ? old : current);
        let completed = false;
        const pending = readMapFrame(map).then(frame => { completed = true; return { frame }; }, error => ({ error }));
        if (mode !== 'zoom-in' && mode !== 'zoom-out') {
          await new Promise(resolve => setTimeout(resolve, 150));
          expect(completed).toBe(false);
          if (mode === 'incomplete' || mode === 'empty') await map.locator(`[data-zoom="${current}"]`).evaluate((el, html) => { el.innerHTML = html; }, tiles(current, current));
          else if (mode === 'hidden') await map.locator(`[data-zoom="${current}"]`).evaluate(el => { (el as HTMLElement).style.opacity = '1'; });
          else await map.locator(`[data-zoom="${old}"]`).evaluate(el => { (el as HTMLElement).style.zIndex = '17'; });
        }
        const result = await pending;
        if ('error' in result) throw result.error;
        expect(result.frame.z).toBe(current);
      } finally { await browser.close(); await server.stop(true); }
    }, 25_000);
  }
}
