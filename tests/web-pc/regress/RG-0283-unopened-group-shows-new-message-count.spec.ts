// Источник: Ввод ручных tests, строка f8c9bffd-1e9d-45e9-b5df-7f8088765896
// Редакция: 6e62aa362f05ed9af23bca4cff275fbe0d31933b4be16357fb27d437a9525fb8
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { listTile, sendWhileAway } from '../fixtures/chat-list/group-list';

test('RG-0283 Увидеть счётчик у неоткрытой группы после входящего сообщения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser,page,testInfo,async (peer,name) => {
    await sendWhileAway(page,peer);
    const own = listTile(peer,name);
    await test.step('1. П2 открыть «Чаты», оставив группу невыбранной.', async () => {
      await peer.getByTestId('sidebar-chats-link').click();
      await expect(own.tile).toBeVisible();
      await expect(own.tile).not.toHaveAttribute('data-state','active');
      // Ожидание 1: После шага 1 на плитке есть счётчик непрочитанных сообщений.
      await expect(own.unread).toBeVisible();
      await expect(own.unread).toHaveText(/^\s*[1-9]\d*\+?\s*$/);
    });
  });
});
