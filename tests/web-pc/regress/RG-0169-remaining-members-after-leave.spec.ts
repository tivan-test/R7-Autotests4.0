// Источник: Ввод ручных tests, строка 1fc2e48f-2e81-428f-bb88-6c1620543074
// Редакция: 0bf8448f53f7bfaad7e76201d43feb398f49590dcc81b5d05e53026b2008ab9b
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { groupTile } from '../fixtures/conferences/group';
import { leavePrompt, threeInGroup, members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0169 Проверить оставшийся состав группы', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await threeInGroup(browser, page, testInfo, true, async (peer, third, name) => {
    const modal = await leavePrompt(third, name);
    await modal.getByRole('button', { name: /^(?:покинуть|выйти)$/i }).click();
    await expect(groupTile(third, name)).toHaveCount(0);
    await test.step('1. На П1, затем на П2 открыть «Информация о группе» → «Участники группы».', async () => {
      // Ожидание 1: После шага 1 группа по-прежнему доступна П1 и П2. В списке ровно два имени, П1 и П2.
      for (const actor of [page, peer]) {
        const list = members(actor);
        await list.open(name);
        await expect(groupTile(actor, name)).toBeVisible();
        await list.exact([participantName(1), participantName(2)]);
      }
    });
  });
});
