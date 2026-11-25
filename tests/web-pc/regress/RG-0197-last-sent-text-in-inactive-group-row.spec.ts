import { visiblePayload } from '../fixtures/channels/visible-message-payload';
// Источник: Ввод ручных tests, строка e934bef4-8430-4988-9b04-fb55b357cdad
// Редакция: 35de9450b8121183391615c39ca35fa273247a43910c5a3ed92c1ab957b488c7
import { expect, test } from '@playwright/test';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { withTestCleanup } from '../fixtures/chat';
import { secondChat } from '../fixtures/personal-messages/private-text';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupTile, ownedGroup } from '../fixtures/conferences/group';

test('RG-0197 Текст последнего сообщения на строке группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser,page,async peer => {
    // П2 остаётся в своей личной переписке ещё до создания новой группы.
    await secondChat(peer);
    const group = ownedGroup(page,{});
    await withTestCleanup({page,testInfo,cleanup:()=>group.remove()},async()=>{
      await group.create();
      const name=group.name;
    const tile = groupTile(peer, name);
    await expect(tile).toBeVisible();
    await expect(tile).not.toHaveAttribute('data-state', 'active');
    const suffix = crypto.randomUUID();
    const last = 'TEST_Последнее_' + suffix;
    await sendGroupText(page, 'TEST_Первое_' + suffix);
    await sendGroupText(page, last);
    await test.step('1. На П2 найти строку этой группы в «Чатах», не открывая её.', async () => {
      await expect(tile.getByTestId('chat-name')).toHaveText(name);
      // Ожидание 1: После шага 1 под названием группы показан текст TEST_Последнее.
      await expect(tile.getByTestId('message-preview-text')).toBeVisible();
      await expect.poll(() => visiblePayload(tile.getByTestId('message-preview-text'), last)).toBe(true);
      await expect(tile).not.toHaveAttribute('data-state', 'active');
    });
    });
  });
});
