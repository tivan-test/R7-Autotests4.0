// Источник: Ввод ручных tests, строка 4bb42577-208b-4282-b55f-0f527b6e9ac6
// Редакция: 654607473d0b0839d37947653de46549ac3bf38e7fd4ea6d9c1f2e4675c1c67b
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { foundGroupMessage } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0107 Выход из поиска по группе при переходе в «Звонки»', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (_peer, name) => {
    const search = await foundGroupMessage(page, name);
    await test.step('1. На левой панели нажать «Звонки».', () => page.getByTestId('sidebar-calls-link').click());
    await test.step('2. Посмотреть заголовок раздела и верхнюю строку поиска.', async () => {
      // Ожидание 1: После шага 2 открыты «Звонки» с общей строкой поиска. Фильтр по прежней группе и результат TEST_Метка больше не отображаются.
      await expect(page).toHaveURL(/\/calls(?:[/?#]|$)/);
      // Техдолг: .heading__name--main; проверен: уникален и работает; CallList, нужен testid заголовка раздела.
      await expect(page.locator('.heading__name--main').filter({ hasText: /^Звонки$/ })).toBeVisible();
      await expect(page.getByTestId('users-search-input')).toBeVisible();
      await expect(search.input).toBeHidden();
      await expect(search.result).toBeHidden();
    });
  });
});
