// Источник: Ввод ручных tests, строка 18c86872-1677-4c71-a0bf-a8e471576b64
// Редакция: 8ea9de1518b400118163ecf4ab276de99566665470484704680151b4d818805a
import { expect, test } from '@playwright/test';
import { groupTile } from '../fixtures/conferences/group';
import { threeInGroup, leavePrompt } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0113 Проверить выход П3 в его сессии', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await threeInGroup(browser, page, testInfo, true, async (_peer, third, name) => {
    const tile = groupTile(third, name);
    await expect(tile).toBeVisible();
    const modal = await leavePrompt(third, name);
    await test.step('1. Подтвердить выход именно из указанной группы.', async () => {
      await modal.getByRole('button', { name: /^(?:покинуть|выйти)$/i }).click();
      // Ожидание 1: После шага 1 чат исчез из списка П3.
      await expect(modal).toBeHidden();
      await expect(third.getByTestId('chats-list')).toBeVisible();
      await expect(tile).toHaveCount(0);
    });
  });
});
