// Источник: Ввод ручных tests, строка 5cd829d9-3d64-4521-ae7f-09225aa38bb9
// Редакция: 44195d9363e23eaf932820d400ee877853ab1ed7c88d8a8544240297a1079e25
import { expect, test } from '@playwright/test';
import { withMap, distance } from '../fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

test('RG-0219 Увеличение масштаба карты', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMap(page, testInfo, async m => {
    const before = await test.step('1. Выбрать на экране две близкие улицы или два перекрёстка для сравнения.', () => m.read());
    const base = distance(before.points.ilyinka, before.points.varvarka);
    await test.step('2. Нажать «+» («Увеличить») и дождаться перерисовки.', async () => {
      await m.plus.click();
      await expect.poll(async () => (await m.read()).z).toBe(before.z + 1);
      // Ожидание 1: После шага 2 расстояние на экране между выбранными ориентирами увеличилось. В окне виден меньший участок карты.
      const after = await m.read();
      expect(distance(after.points.ilyinka, after.points.varvarka)).toBeGreaterThan(base*1.75);
      expect(after.span).toBeLessThan(before.span);
      expect(after.west).toBeGreaterThan(before.west);
      expect(after.east).toBeLessThan(before.east);
    });
  });
});
