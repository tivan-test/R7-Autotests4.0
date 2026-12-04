// Источник: Ввод ручных tests, строка 70eeabe3-8f2a-4052-a588-d0294182d010
// Редакция: 2b78f30bdb13a2586edb3d38a6e593444e40b1ba28329dfa707a0f8da4bbc4df
import { expect, test } from '@playwright/test';
import { withMap, distance } from '../fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

test('RG-0221 Перемещение карты перетаскиванием', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMap(page, testInfo, async m => {
    const before = await test.step('1. Запомнить улицу или ориентир в середине карты.', () => m.read());
    const x = before.left+before.width*.3, y = before.top+before.height*.65;
    const pin = await m.pin();
    expect(distance({ x, y },pin)).toBeGreaterThan(40);
    await test.step('2. Зажать свободное место карты в стороне от метки и перетащить карту вправо примерно на треть её ширины.', async () => {
      const free = await m.map.evaluate((el, p) => !!document.elementFromPoint(p.x,p.y)?.closest('.leaflet-tile-pane,.leaflet-container') && !document.elementFromPoint(p.x,p.y)?.closest('button,a,.leaflet-marker-icon,.leaflet-control'), {x,y});
      expect(free).toBe(true);
      await page.mouse.move(x,y); await page.mouse.down();
      // Move over real animation frames and slow down at the endpoint before releasing.
      // Synchronous mouse events otherwise become a high-speed inertial fling in Leaflet.
      for (let frame = 1; frame <= 22; frame++) {
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
        const progress = 1 - (1 - frame / 22) ** 2;
        await page.mouse.move(x + before.width / 3 * progress, y);
      }
    });
    await test.step('3. Отпустить указатель.', () => page.mouse.up());
    await test.step('4. Посмотреть на тот же ориентир.', async () => {
      // Ожидание 1: После шага 4 ориентир сместился по экрану вправо, слева появился соседний участок. Окно выбора точки остаётся открытым.
      await expect.poll(async () => (await m.read()).points.ilyinka.x-before.points.ilyinka.x).toBeGreaterThan(before.width/5);
      const after = await m.read();
      expect(after.west).toBeLessThan(before.west);
      expect(after.z).toBe(before.z);
      await expect(m.modal).toBeVisible();
    });
  });
});
