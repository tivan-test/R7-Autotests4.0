// Источник: Ввод ручных tests, строка 3ef88625-0780-4d65-93ab-1717ffa398d7
// Редакция: bf1806f1033a232bae5881de1005d107f6b315d5baec21a733613e9863b00690
import { expect, test } from '@playwright/test';
import { rapidGroup } from '../fixtures/group-details/revisions/e46747c0da96503e/double-create';
import { groupTile } from '../fixtures/conferences/group';

test('RG-0291 Проверить единственный новый чат у П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await rapidGroup(browser,page,testInfo,async f => {
    await f.doubleSubmit();
    const ids=await test.step('1. На П2 открыть «Чаты».', () => f.readInventory(f.second));
    await test.step('2. Проверить то же название.', async () => {
      const rows = groupTile(f.second,f.name);
      // Ожидание 1: После шага 2 у П2 ровно один новый чат с таким названием.
      expect(ids).toHaveLength(1); expect([...ids].sort()).toEqual(f.responseIds()); await expect(rows).toHaveCount(1); await expect(rows).toBeVisible();
    });
  });
});
