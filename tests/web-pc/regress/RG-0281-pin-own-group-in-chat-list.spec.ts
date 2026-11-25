// Источник: Ввод ручных tests, строка 4acfe582-edcb-494a-a413-0389d1438c33
// Редакция: 54413b87060710da2cfe25a39fbcc4f4c97009fced1ee903d917fe3448a0ec14
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { listTile } from '../fixtures/chat-list/group-list';

test('RG-0281 Закрепление группы в списке чатов', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser,page,testInfo,async (_peer,name) => {
    const own = listTile(page,name);
    await expect(own.pin).toBeHidden();
    await own.showMenu();
    await test.step('1. Выбрать «Закрепить» и снова открыть меню той же группы.', async () => {
      await own.pinGroup();
      await own.showMenu();
      // Ожидание 1: После шага 1 у группы виден значок закрепления. В её меню доступно «Открепить».
      await expect(own.pin).toBeVisible();
      await expect(own.item('Открепить')).toBeVisible();
      await expect(own.item('Открепить')).toBeEnabled();
    });
  });
});
