// Источник: Ввод ручных tests, строка 5231d4b3-2bac-4c43-a047-9ba91d2ad590
// Редакция: 229a80d86af58afc8595ff704e5e70d3e51fcfb9820ba22beee7e510952ba487
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName, groupTile } from '../fixtures/conferences/group';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('SM-0116 Проверить добавление П3 в состав группы', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, false, async f => {
    await f.guest.goto(f.url);
    const memberChat = groupTile(f.guest, f.name);
    await expect.poll(async () => await f.ui.join.isVisible() || await memberChat.isVisible()).toBe(true);
    if (await f.ui.join.isVisible()) await f.ui.join.click();
    await expect(groupTile(f.guest, f.name)).toBeVisible();
    await test.step('1. На П1 открыть «Информация о группе» → «Участники группы».', async () => {
      const list = members(page);
      await list.open(f.name);
      // Ожидание 1: После шага 1 П3 появился в списке один раз, всего 3 участника.
      await list.exact([participantName(1), participantName(2), thirdName()]);
      await expect(list.names.filter({ hasText: thirdName() })).toHaveCount(1);
    });
  });
});
