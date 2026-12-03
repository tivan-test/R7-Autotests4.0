// Источник: Ввод ручных tests, строка ee260ea7-30a2-4c53-a8dc-e3ddbc35501f
// Редакция: cbadc5ac27f21bfdbe99afb2c953bbd765f33c3343012bb14ccca4515eaef1b0
import { expect, test } from '@playwright/test';
import { loadedChats } from '../fixtures/chat-list/loaded-chats';
import { thirdName, groupTile } from '../fixtures/conferences/group';
import { threeInGroup, choosePerson, addMembers } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0168 Проверить отсутствие группы у П3 после отмены его добавления', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await threeInGroup(browser, page, testInfo, false, async (_peer, third, name) => {
    await expect(groupTile(third, name)).toHaveCount(0);
    const modal = await addMembers(page, name);
    await choosePerson(modal, thirdName());
    await modal.getByRole('button', { name: /^отменить$/i }).click();
    await expect(modal).toBeHidden();
    await test.step('1. На П3 проверить список чатов по уникальному названию группы.', async () => {
      const confirmGroupSearch = await loadedChats(third, name);
      await confirmGroupSearch();
      // Ожидание 1: После шага 1 группа отсутствует в чатах П3.
      await expect(groupTile(third, name)).toHaveCount(0);
    });
  });
});
