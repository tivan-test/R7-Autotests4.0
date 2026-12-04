// Источник: Ввод ручных tests, строка 7415cf24-95f8-4c73-b2d0-4c858cdf7474
// Редакция: 84973241d17c90e9a9bf99a74ef2e4ab5adb8244c73810b4a74d184357edce3c
import { expect, test } from '@playwright/test';
import { withMap, distance } from '../fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

test('RG-0223 Положение метки после изменения масштаба', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMap(page, testInfo, async m => {
    await test.step('1. Перетащить метку к заметному общедоступному ориентиру, дождаться адреса.', () => m.dragTo('basil'));
    const address = await test.step('2. Записать его.', () => m.address.innerText());
    const before = await m.read();
    await test.step('3. Нажать «+», затем «−», чтобы вернуться к прежнему масштабу.', async () => {
      // Техдолг: .leaflet-map-pane; проверен: уникален и работает; завершение анимации штатной панели Leaflet.
      const pane = m.map.locator('.leaflet-map-pane');
      const idle = () => pane.evaluateAll(nodes => nodes.length === 1 && !nodes[0].classList.contains('leaflet-zoom-anim'));
      await m.plus.click();
      await expect.poll(async () => (await m.read()).z).toBe(before.z+1);
      await expect.poll(idle).toBe(true);
      await m.minus.click();
      await expect.poll(async () => (await m.read()).z).toBe(before.z);
      await expect.poll(idle).toBe(true);
    });
    await test.step('4. Сравнить адрес и положение метки относительно ориентира с исходными.', async () => {
      // Ожидание 1: После шага 4 после возврата масштаба адрес прежний и метка указывает на тот же ориентир.
      await expect(m.address).toHaveText(address.trim());
      expect(distance(await m.pin(),(await m.read()).points.basil)).toBeLessThan(8);
    });
  });
});
