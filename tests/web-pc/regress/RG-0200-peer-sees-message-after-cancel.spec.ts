// Источник: Ввод ручных tests, строка e842e614-6a06-4240-9b88-11a153d269e5
// Редакция: 99663714a99a710a59b794a4eda4afd7c65776f4ec49bd1492174bbea6e9efba
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';
import { openGroup } from '../fixtures/conferences/group';
import { deletion } from '../fixtures/group-broadcasts/message-dialog';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { observeOwnSends } from '../fixtures/chat-map/confirmed-message';

test('RG-0200 Увидеть у П2 сообщение, удаление которого отменил П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  const confirmedSend = observeOwnSends(page);
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await peer.goto('/contacts');
    const text = 'TEST_' + crypto.randomUUID();
    let messageId = '';
    await confirmedSend(() => sendGroupText(page, text), id => { messageId = id; });
    const message = groupMessage(page, text), modal = deletion(page);
    await expect(message.row).toHaveAttribute('id', messageId);
    await message.row.getByTestId('message-bubble').click({ button: 'right' });
    await message.menu.getByTestId('context-menu-item').and(page.locator('[data-option="delete"]')).click();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /^отменить$/i }).click();
    await expect(modal).toBeHidden();
    await test.step('1. На П2 открыть ту же группу.', async () => {
      await peer.goto('/chats'); await openGroup(peer, name);
      // Ожидание 1: После шага 1 то же сообщение осталось в истории группы у П2.
      const surviving = groupMessage(peer, text);
      await surviving.assertText();
      await expect(surviving.row).toBeVisible();
      await expect(surviving.row.getByText(participantName(1), { exact: true })).toBeVisible();
    });
  });
});
