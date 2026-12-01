// Источник: Ввод ручных tests, строка 0f8241b4-d11c-48dc-b599-885fc2d385ce
// Редакция: 6bf14468e192747d1b6a750d67d40d289da29630992213165d853b158cf9da3e
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { openGroup } from '../fixtures/conferences/group';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';
import { observeOwnSends } from '../fixtures/chat-map/confirmed-message';

test('SM-0121 Отправить ответ и проверить цитату в истории', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  const confirmedQuestion = observeOwnSends(page);
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const suffix = crypto.randomUUID();
    const question = 'TEST_Вопрос_' + suffix;
    const answer = 'TEST_Ответ_' + suffix;
    await confirmedQuestion(() => sendGroupText(page, question), () => {});
    const confirmedAnswer = observeOwnSends(peer);
    await peer.goto('/chats');
    await openGroup(peer, name);
    const msg = groupMessage(peer, question);
    await msg.row.getByTestId('message-bubble').click({ button: 'right' });
    await msg.option('Ответить').click();
    const previews = peer.getByTestId('chat-main').getByText(question,{exact:true}).filter({visible:true});
    await expect.poll(() => previews.evaluateAll(nodes => nodes.some(node =>
      node.closest('[class^="replyAttachment__"]') !== null))).toBe(true);
    await test.step('1. Отправить от П2 ответ TEST_Ответ.', () =>
      confirmedAnswer(() => sendGroupText(peer, answer), () => {}));
    await test.step('2. На П1 открыть эту группу.', async () => {
      await page.goto('/chats');
      await openGroup(page, name);
      // Ожидание 1: После шага 2 у ответа П2 видна цитата с текстом сообщения П1.
      const row = groupMessage(page, answer).row;
      await expect(row.getByTestId('message-reply')).toBeVisible();
      await expect(row.getByTestId('message-reply')).toContainText(question);
      await expect(row.getByTestId('message-reply-user-name')).toHaveText(participantName(1));
      await expect.poll(() => visiblePayload(row.getByTestId('message-text'),answer)).toBe(true);
    });
  });
});
