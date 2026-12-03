import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { renderedMapLayer } from '../../tests/web-pc/fixtures/chat-map/rendered-map-layer';

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  test(`MAP-LAYER ${engine}: rejects empty, loading, isolated and unrelated drawings`, async () => {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
      await page.setContent('<style>body{margin:0}canvas{display:block}</style>' +
        '<div role="application" aria-label="Карта·Управление"><canvas width="600" height="600"></canvas></div>');
      const map = page.getByRole('application');
      const draw = async (mode: string) => map.evaluate((scope, mode) => {
        const canvas = scope.querySelector('canvas')!, context = canvas.getContext('2d')!;
        context.clearRect(0, 0, 600, 600);
        if (mode === 'transparent') return;
        if (mode === 'solid') { context.fillStyle = '#eee'; context.fillRect(0, 0, 600, 600); return; }
        // Seven flat loading colours and one local icon remain insufficient even though visible.
        const bound = mode === 'icon' ? 200 : 600;
        for (let y = 0; y < bound; y += 5) for (let x = 0; x < bound; x += 5) {
          context.fillStyle = mode === 'loader' ? ['#fff', '#eee', '#ddd', '#ccc', '#bbb', '#aaa', '#999'][(x + y) % 7]
            : `rgb(${x % 251},${y % 253},${(x * 3 + y * 7) % 249})`;
          context.fillRect(x, y, 5, 5);
        }
      }, mode);
      for (const mode of ['transparent', 'solid', 'loader', 'icon']) {
        await draw(mode);
        expect((await renderedMapLayer(page)).rendered, mode).toBe(false);
      }
      await draw('detailed');
      expect((await renderedMapLayer(page)).rendered).toBe(true);
      await page.evaluate(() => {
        const cover = document.createElement('div'); cover.id = 'cover';
        cover.style.cssText = 'position:fixed;inset:0 auto auto 0;width:600px;height:600px;background:black;z-index:2';
        document.body.append(cover);
      });
      expect((await renderedMapLayer(page)).rendered, 'fully covered map').toBe(false);
      await page.evaluate(() => document.getElementById('cover')!.style.width = '240px');
      expect((await renderedMapLayer(page)).rendered, 'map remains visible beside a panel').toBe(true);
      await page.evaluate(() => document.getElementById('cover')!.remove());
      await map.evaluate(scope => (scope as HTMLElement).style.cssText = 'width:8px;height:8px;overflow:hidden');
      expect((await renderedMapLayer(page)).rendered, 'clipped map').toBe(false);
      await map.evaluate(scope => (scope as HTMLElement).style.cssText = '');
      await map.evaluate(scope => {
        const outside = scope.querySelector('canvas')!.cloneNode() as HTMLCanvasElement;
        outside.getContext('2d')!.drawImage(scope.querySelector('canvas')!, 0, 0);
        scope.after(outside);
        scope.querySelector('canvas')!.getContext('2d')!.clearRect(0, 0, 600, 600);
      });
      expect((await renderedMapLayer(page)).rendered, 'unrelated canvas').toBe(false);
      await draw('detailed');
      await map.evaluate(scope => (scope as HTMLElement).style.opacity = '0');
      expect((await renderedMapLayer(page)).rendered, 'hidden map').toBe(false);
      await map.evaluate(scope => { (scope as HTMLElement).style.opacity = '1'; (scope as HTMLElement).style.transform = 'translateX(1000px)'; });
      expect((await renderedMapLayer(page)).rendered, 'outside viewport').toBe(false);
      await map.evaluate(scope => { (scope as HTMLElement).style.transform = ''; scope.after(scope.cloneNode(true)); });
      expect((await renderedMapLayer(page)).rendered, 'ambiguous map').toBe(false);
    } finally { await browser.close(); }
  }, 30_000);
}
