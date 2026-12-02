// Источник: Ввод ручных tests, строка 425a9fac-e104-442f-a668-c199c8df9d62
// Редакция: 26bb466d3d4b1cc19973ea98a0cbc9f6949cef34b39fe13c75d7fc47e62ab281
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName } from '../fixtures/conferences/group';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0172 Проверить П3 в составе группы', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, true, async f => {
    await f.submit();
    await f.selectRequest();
    await f.decide(true);
    await page.goto('/chats');
    await test.step('1. На П1 открыть список участников.', async () => {
      const list = members(page);
      await list.open(f.name);
      // Ожидание 1: После шага 1 в группе ровно три участника, П3 указан один раз.
      await list.exact([participantName(1), participantName(2), thirdName()]);
      await expect(list.names.filter({ hasText: thirdName() })).toHaveCount(1);
    });
  });
});
