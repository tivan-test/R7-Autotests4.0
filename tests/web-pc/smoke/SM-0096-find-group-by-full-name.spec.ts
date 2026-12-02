// Источник: Ввод ручных tests, строка 5767d248-a5b9-4594-8740-834bf99ab793
// Редакция: 2607030f24c496e9d796f4a7d36f32d4d187ac55086a9181fdf3ca6db1e1ebd3
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { groupResult } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';

test('SM-0096 Поиск группы по полному названию', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await page.goto('/chats');
    const field = page.getByTestId('users-search-input');
    await expect(field).toHaveValue('');
    await test.step('1. В верхнюю строку общего поиска ввести полное название этой группы.', () => field.fill(name));
    await test.step('2. Посмотреть найденные группы.', async () => {
      const result = groupResult(page, name);
      // Ожидание 1: После шага 2 среди найденных групп есть строка с полным введённым названием.
      await expect(result).toBeVisible();
      await expect(result).toHaveText(name);
    });
  });
});
