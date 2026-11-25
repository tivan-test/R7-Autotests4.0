// Источник: Ввод ручных tests, строка 904b01e1-311f-4def-8a09-fa5d50daf97e
// Редакция: 89c38565f50595c26cf802239c432f469e3fa1de4c4743a3ee83232e83974f39
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName, groupTile } from '../fixtures/conferences/group';
import { threeInGroup, members, choosePerson, addMembers } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('SM-0115 Проверить обновлённый состав в сессии П2', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await threeInGroup(browser, page, testInfo, false, async (peer, third, name) => {
    const modal = await addMembers(page, name);
    await choosePerson(modal, thirdName());
    await modal.getByRole('button', { name: /^сохранить$/i }).click();
    await expect(modal).toBeHidden();
    await expect(groupTile(third, name)).toBeVisible();
    await test.step('1. На П2 открыть список участников той же группы.', async () => {
      const list = members(peer);
      await list.open(name);
      // Ожидание 1: После шага 1 у П2 также указано 3 участника, имя П3 встречается один раз.
      await list.exact([participantName(1), participantName(2), thirdName()]);
      await expect(list.names.filter({ hasText: thirdName() })).toHaveCount(1);
    });
  });
});
