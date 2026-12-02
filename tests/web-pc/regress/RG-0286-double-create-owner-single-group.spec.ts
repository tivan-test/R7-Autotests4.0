// Источник: Ввод ручных tests, строка 4d4fb4df-2676-4aa5-8cee-b43772551aca
// Редакция: 69ea7774c082a318778adf77995b66a536af692287174032bc2fb1e5997ad8e8
import { expect, test } from '@playwright/test';
import { rapidGroup } from '../fixtures/group-details/revisions/e46747c0da96503e/double-create';
import { groupTile } from '../fixtures/conferences/group';
import { closeOptionalInvite } from '../fixtures/creation-options/group-creation';

test('RG-0286 Дважды нажать «Создать» и проверить единственную группу у П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await rapidGroup(browser,page,testInfo,async f => {
    await test.step('1. Дважды быстро нажать финальную кнопку «Создать».', () => f.doubleSubmit());
    await test.step('2. Закрыть приглашение, если оно открылось.', () => closeOptionalInvite(page));
    await test.step('3. На П1 проверить список чатов по точному названию.', async () => {
      const ids=await f.readInventory(page); const rows = groupTile(page,f.name);
      // Ожидание 1: После шага 3 на П1 появилась одна группа с указанным названием.
      expect(ids).toHaveLength(1); expect([...ids].sort()).toEqual(f.responseIds()); await expect(rows).toHaveCount(1); await expect(rows).toBeVisible();
    });
  });
});
