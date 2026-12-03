// Источник: Ввод ручных tests, строка 0f8241b4-d11c-48dc-b599-885fc2d385ce
// Редакция: 6bf14468e192747d1b6a750d67d40d289da29630992213165d853b158cf9da3e
import { expect, test, type Page } from '@playwright/test';
import { readVisibleMessageTexts } from '../fixtures/channels/visible-message-payload';
import { readVisibleTexts } from '../fixtures/rendered-text';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { openGroup } from '../fixtures/conferences/group';
import { observeOwnSends } from '../fixtures/chat-map/confirmed-message';

function messageById(page: Page, id: string) {
  const escapedId = id.replace(/^[\d-]/, first => '\\' + first.charCodeAt(0).toString(16) + ' ');
  // Техдолг: #VALUE; проверен: уникален и работает; MessageTemplateWrapper использует серверный ID из observeOwnSends.
  const identity = page.locator(`#${escapedId}`);
  return page.getByTestId('chat-main').getByTestId('messages-list').getByTestId('message-bubble-wrapper')
    .and(identity);
}

test('SM-0121 Отправить ответ и проверить цитату в истории', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  const confirmedQuestion = observeOwnSends(page);
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const suffix = crypto.randomUUID();
    const question = 'TEST_Вопрос_' + suffix;
    const answer = 'TEST_Ответ_' + suffix;
    let questionId = '';
    await confirmedQuestion(() => sendGroupText(page, question), id => { questionId = id; });
    const confirmedAnswer = observeOwnSends(peer);
    await peer.goto('/chats');
    await openGroup(peer, name);
    const questionRow = messageById(peer, questionId);
    await expect.poll(() => readVisibleMessageTexts(questionRow.getByTestId('message-text'))).toEqual([question]);
    await questionRow.getByTestId('message-bubble').click({ button: 'right' });
    await peer.getByTestId('context-menu').filter({ visible: true }).getByText('Ответить', { exact: true }).click();
    const previews = peer.getByTestId('chat-main').getByText(question,{exact:true}).filter({visible:true});
    await expect.poll(() => previews.evaluateAll(nodes => nodes.some(node =>
      node.closest('[class^="replyAttachment__"]') !== null))).toBe(true);
    let answerId = '';
    await test.step('1. Отправить от П2 ответ TEST_Ответ.', () =>
      confirmedAnswer(() => sendGroupText(peer, answer), id => { answerId = id; }));
    await test.step('2. На П1 открыть эту группу.', async () => {
      await page.goto('/chats');
      await openGroup(page, name);
      // Ожидание 1: После шага 2 у ответа П2 видна цитата с текстом сообщения П1.
      const row = messageById(page, answerId);
      const quote = row.getByTestId('message-reply');
      const quotedText = quote.getByTestId('message-reply-attachment-text').filter({ visible: true });
      const author = quote.getByTestId('message-reply-user-name');
      await expect(quote).toBeVisible();
      await expect.poll(() => quotedText.evaluateAll(readVisibleTexts)).toEqual([question]);
      await expect(author).toBeVisible();
      await expect(author).toHaveText(participantName(1));
      await expect.poll(() => readVisibleMessageTexts(row.getByTestId('message-text'))).toEqual([answer]);
    });
  });
});
