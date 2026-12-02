// Источник: Ввод ручных tests, строка 7d9cdcbe-7271-4990-bba4-5b7e1bc97777
// Редакция: fb4492c48536bf78ad1733ca087dc0b104035c49c869c55064798445dc61ed71
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName, groupTile } from '../fixtures/conferences/group';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0170 Проверить, что повторный переход не удвоил участника', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, false, async f => {
    await f.guest.goto(f.url);
    const memberChat = groupTile(f.guest, f.name);
    await expect.poll(async () => await f.ui.join.isVisible() || await memberChat.isVisible()).toBe(true);
    if (await f.ui.join.isVisible()) await f.ui.join.click();
    await expect(groupTile(f.guest, f.name)).toBeVisible();
    const before = members(page);
    await before.open(f.name);
    await before.exact([participantName(1), participantName(2), thirdName()]);
    await f.guest.goto(f.url);
    await expect(groupTile(f.guest, f.name)).toHaveAttribute('data-state', 'active');
    await page.goto('/chats');
    await test.step('1. На П1 открыть список участников этой группы.', async () => {
      const list = members(page);
      await list.open(f.name);
      // Ожидание 1: После шага 1 в группе по-прежнему три участника, имя П3 встречается ровно один раз.
      await list.exact([participantName(1), participantName(2), thirdName()]);
      await expect(list.names.filter({ hasText: thirdName() })).toHaveCount(1);
    });
  });
});
