// Источник: Ввод ручных tests, строка ebf84f3c-939f-4a84-a561-9ab1e4f5127b
// Редакция: 9c8229a55f28d4508f46c5cd0dcc13536216935981f3ae5d2dc7920b847a449f
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { groupTile } from '../fixtures/conferences/group';
import { leavePrompt } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0110 Отменить выход и сохранить группу у П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const dialog = await leavePrompt(peer, name);
    await test.step('1. Нажать «Отменить».', async () => {
      await dialog.getByRole('button', { name: /^отменить$/i }).click();
      // Ожидание 1: После шага 1 подтверждение закрылось, группа осталась в списке П2.
      await expect(dialog).toBeHidden();
      await expect(groupTile(peer, name)).toBeVisible();
    });
  });
});
