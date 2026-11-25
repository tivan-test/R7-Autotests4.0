// Источник: Ввод ручных tests, строка 9a5d9ad7-90ef-4c8b-b214-b8feb11e6db7
// Редакция: fde5782526630228a7e7b15e6ee8531e06a964a45cfda079fc49b2b44ed25505
import { expect, test } from '@playwright/test';
import { withTestGroup, groupPermissions } from '../fixtures/group-notifications/group-management';

test('RG-0102 Сохранить включённый «Просмотр информации о совещании»', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const initial = await groupPermissions(page, name);
    if (await initial.option.isChecked()) await initial.label.click();
    await expect(initial.option).not.toBeChecked();
    await initial.save.click();
    await expect(initial.form).toBeHidden();
    const reopened = await groupPermissions(page, name);
    await expect(reopened.option).not.toBeChecked();
    await test.step('1. Включить пункт обратно.', async () => {
      await reopened.label.click();
      await expect(reopened.option).toBeChecked();
    });
    await test.step('2. Сохранить и снова открыть разрешения.', async () => {
      await reopened.save.click();
      await expect(reopened.form).toBeHidden();
      const saved = await groupPermissions(page, name);
      // Ожидание 1: После шага 2 показан включённый переключатель.
      await expect(saved.label).toBeVisible();
      await expect(saved.option).toBeChecked();
    });
  });
});
