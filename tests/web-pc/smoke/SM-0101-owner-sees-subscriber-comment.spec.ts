// Источник: Ввод ручных tests, строка a7b87264-01ee-4972-8c3d-8e6b99eabb87
// Редакция: 43301def9eb7b08ee3eb25d8843abb09e24838e97acd44fd6e7d3c073fb8a977
import { expect, test } from '@playwright/test';
import { type Locator } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { messageText, openChannel, openThread, withPublishedChannel } from '../fixtures/channels/published-channel';
import { visiblePayload } from '../fixtures/channels/visible-message-payload';

function threadReply(drawer: Locator, comment: string) {
  const replies = drawer.getByTestId('messages-list').filter({ has: drawer.page().getByTestId('message-thread-start') });
  return replies.getByTestId('message-bubble-wrapper').filter({ has: messageText(drawer.page(), comment) });
}

test('SM-0101 Проверить опубликованный комментарий П2 под записью канала', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, true, 'TEST_Публикация', async (second, name, text) => {
    await openChannel(second, name);
    const drawer = await openThread(second, name, text);
    const comment = 'TEST_Комментарий_' + crypto.randomUUID();
    await test.step('1. Отправить от П2 уникальный текст TEST_Комментарий.', async () => {
      const field = drawer.getByTestId('chat-keyboard-input');
      await expect(field).toBeEditable();
      await field.fill(comment);
      await field.press('Enter');
      await expect(threadReply(drawer, comment)).toBeVisible();
    });
    await test.step('2. На П1 открыть обсуждение той же публикации.', async () => {
      const discussion = await openThread(page, name, text);
      // Ожидание 1: После шага 2 под выбранной публикацией виден текст комментария, автор — П2.
      const reply = threadReply(discussion, comment);
      await expect(reply.getByTestId('message-text')).toBeVisible();
      await expect.poll(() => visiblePayload(reply.getByTestId('message-text'), comment)).toBe(true);
      await expect(reply.getByText(participantName(2), { exact: true })).toBeVisible();
    });
  });
});
