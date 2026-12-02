// Источник: Ввод ручных tests, строка 04c7d19b-8071-4e19-bd0f-9a302b6a3d0f
// Редакция: 14255c48df38348fc854e8d2c63867825c4abc82b39c03fd585e98213ddace90
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { listTile, sendWhileAway } from '../fixtures/chat-list/group-list';

test('RG-0280 Пометить эту группу прочитанной и проверить исчезновение счётчика', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser,page,testInfo,async (peer,name) => {
    const own = listTile(peer,name);
    await sendWhileAway(page,peer);
    await peer.goto('/chats');
    await expect(own.tile).not.toHaveAttribute('data-state','active');
    await expect(own.unread).toBeVisible();
    await expect(own.unread).toHaveText(/^\s*[1-9]\d*\+?\s*$/);
    await own.showMenu();
    await test.step('1. В меню плитки этой группы выбрать «Пометить как прочитанное».', async () => {
      await own.item('Пометить как прочитанное').click();
      // Ожидание 1: После шага 1 счётчик непрочитанных сообщений на плитке исчез.
      await expect(own.tile).toBeVisible();
      await expect(own.unread).toBeHidden();
    });
  });
});
