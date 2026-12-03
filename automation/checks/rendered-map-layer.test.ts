import { expect, test } from 'bun:test';
import { chromium, firefox, webkit, expect as browserExpect } from '@playwright/test';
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
      await page.evaluate(() => {
        const scope = document.querySelector<HTMLElement>('[role=application]')!;
        scope.style.cssText = 'position:relative;z-index:1';
        const outside = document.querySelector<HTMLCanvasElement>('body > canvas')!;
        outside.style.cssText = 'position:absolute;left:0;top:0;z-index:0';
      });
      expect((await renderedMapLayer(page)).rendered, 'foreign drawing behind transparent map').toBe(false);
      await page.evaluate(() => {
        const scope = document.querySelector<HTMLElement>('[role=application]')!;
        scope.append(document.querySelector<HTMLCanvasElement>('body > canvas')!);
      });
      expect((await renderedMapLayer(page)).rendered, 'map-owned composed layer').toBe(true);
      await map.evaluate(scope => {
        scope.querySelector('canvas[style]')!.remove();
        (scope as HTMLElement).style.cssText = '';
      });
      await draw('detailed');
      await map.evaluate(scope => (scope as HTMLElement).style.opacity = '0');
      expect((await renderedMapLayer(page)).rendered, 'hidden map').toBe(false);
      await map.evaluate(scope => { (scope as HTMLElement).style.opacity = '1'; (scope as HTMLElement).style.transform = 'translateX(1000px)'; });
      expect((await renderedMapLayer(page)).rendered, 'outside viewport').toBe(false);
      await map.evaluate(scope => { (scope as HTMLElement).style.transform = ''; scope.after(scope.cloneNode(true)); });
      expect((await renderedMapLayer(page)).rendered, 'ambiguous map').toBe(false);
    } finally { await browser.close(); }
  }, 30_000);

  if (engine !== 'firefox') test(`MAP-LAYER ${engine}: reads composed WebGL with a transient drawing buffer`, async () => {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 2 });
      await page.setContent('<style>body{margin:0}canvas{display:block}</style>' +
        '<div role="application" aria-label="Карта"><canvas width="600" height="600"></canvas></div>');
      const started = await page.evaluate(() => {
        const canvas = document.querySelector('canvas')!, gl = canvas.getContext('webgl', { preserveDrawingBuffer: false });
        if (!gl) return false;
        const shader = (type: number, source: string) => {
          const value = gl.createShader(type)!; gl.shaderSource(value, source); gl.compileShader(value);
          if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) throw Error('Native shader did not compile');
          return value;
        };
        const program = gl.createProgram()!;
        gl.attachShader(program, shader(gl.VERTEX_SHADER,
          'attribute vec2 p; varying vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }'));
        gl.attachShader(program, shader(gl.FRAGMENT_SHADER,
          'precision mediump float; varying vec2 uv; void main(){ gl_FragColor=vec4(uv,.4,1.); }'));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Native program did not link');
        gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
        const position = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, 600, 600);
        const draw = () => { gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); requestAnimationFrame(draw); };
        requestAnimationFrame(draw);
        return gl.getContextAttributes()?.preserveDrawingBuffer === false;
      });
      expect(started).toBe(true);
      await browserExpect.poll(async () => (await renderedMapLayer(page)).rendered, { timeout: 5000 }).toBe(true);
    } finally { await browser.close(); }
  }, 30_000);
}
