// Источник: Ввод ручных tests, строка 2dbd55ff-bee6-4e6f-a880-824dd8de832b
// Редакция: 3ab37c297ae846ae9103b61f502b91a71ec75515ad30a25f3a1a3bde2a32d4c1
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';
import { groupTile, openGroup } from '../fixtures/conferences/group';

test('SM-0125 Найти сообщение в этой группе у П2', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await peer.goto('/contacts');
    const marker = 'TEST_' + crypto.randomUUID();
    await sendGroupText(page, marker);
    await test.step('1. П2 открыть тот же групповой чат.', async () => {
      await peer.goto('/chats');
      await openGroup(peer, name);
      // Ожидание 1: После шага 1 сообщение видно П2 именно в переписке созданной группы.
      await expect(groupTile(peer, name)).toHaveAttribute('data-state','active');
      await groupMessage(peer, marker).assertText();
      await expect(groupMessage(peer, marker).row).toBeVisible();
    });
  });
});
