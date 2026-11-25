// Источник: Ввод ручных tests, строка 9087d29e-5d54-4c6f-8ab8-b8b0c7e1a8b6
// Редакция: 7a1bacd6016c66eee8110fde95ddf2180141013f7142bd2ef87a5c0c95137747
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { confirmedMessage, observeOwnSends } from '../fixtures/chat-map/confirmed-message';
import { peerView } from '../fixtures/chat-map/new-private-message';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { withTestCleanup } from '../fixtures/chat';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0234 Увидеть у П2 входящее сообщение с 😉 от П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    const history = await peerView(peer);
    const transport = observeOwnSends(page);
    await withEmojiDraft(page, testInfo, '', async f => {
      await f.choose('😉');
      await expect(f.chat.input).toHaveText('😉');
      const identity = confirmedMessage(f.chat, transport);
      await withTestCleanup({ page, testInfo, cleanup: () => identity.cleanup() }, async () => {
        await identity.send(() => page.getByTestId('chat-keyboard-send-button').click());
        const own = await identity.identify();
        const clock = (await own.getByTestId('message-status-send-time').innerText()).trim();
        expect(clock).toMatch(/\d{1,2}:\d{2}/);
        const received = identity.incoming(history);
        await test.step('1. Найти новое входящее сообщение от П1 по времени.', async () => {
          await expect(received).toHaveClass(/\bincoming__/);
          await expect(received.getByTestId('message-status-send-time')).toHaveText(clock);
        });
        await test.step('2. Сравнить вид смайлика с выбранным П1.', async () => {
          // Ожидание 1: После шага 2 в сообщении П2 видит тот же подмигивающий 😉, отправитель — П1.
          await expect.poll(() => visiblePayload(received.getByTestId('message-text'), '😉')).toBe(true);
        });
      });
    });
  });
});
