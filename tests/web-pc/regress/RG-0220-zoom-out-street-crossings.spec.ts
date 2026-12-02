// Источник: Ввод ручных tests, строка 1c8de571-f004-4e2e-a0e4-4734386b13eb
// Редакция: fd09b0cc9d7b88d6a23897010d1f627af84d04baaeb0ab8c938080accc9cdf2d
import { expect, test } from '@playwright/test';
import { withMap, distance } from '../fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

test('RG-0220 Уменьшение масштаба карты', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMap(page, testInfo, async m => {
    const before = await test.step('1. Запомнить два видимых перекрёстка и границы показанного участка.', () => m.read());
    const base = distance(before.points.ilyinka, before.points.varvarka);
    await test.step('2. Нажать «−» («Уменьшить») и дождаться перерисовки.', async () => {
      await m.minus.click();
      await expect.poll(async () => (await m.read()).z).toBe(before.z + -1);
      // Ожидание 1: После шага 2 расстояние на экране между перекрёстками уменьшилось. В окне видна территория за прежними границами.
      const after = await m.read();
      expect(distance(after.points.ilyinka, after.points.varvarka)).toBeLessThan(base*0.65);
      expect(after.span).toBeGreaterThan(before.span);
      expect(after.west).toBeLessThan(before.west);
      expect(after.east).toBeGreaterThan(before.east);
    });
  });
});
