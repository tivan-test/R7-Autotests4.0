// Источник: Ввод ручных tests, строка 835abcdf-ab2d-4c95-a3d9-635db0753a5d
// Редакция: b8ca08bcf14a16630fb12b05ffa23fbedeaab57772fecfdea20159c9383703de
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { confirmedMessage, observeOwnSends } from '../fixtures/chat-map/confirmed-message';
import { withTestCleanup } from '../fixtures/chat';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0233 Отправить один 😀 из подготовленного черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const transport = observeOwnSends(page);
  await withEmojiDraft(page, testInfo, '', async f => {
    await f.choose('😀');
    await expect(f.chat.input).toHaveText('😀');
    const identity = confirmedMessage(f.chat, transport);
    await withTestCleanup({ page, testInfo, cleanup: () => identity.cleanup() }, async () => {
      await test.step('1. Нажать кнопку отправки сообщения.', () => identity.send(() => page.getByTestId('chat-keyboard-send-button').click()));
      await test.step('2. Посмотреть последнее исходящее сообщение и поле ввода.', async () => {
        const sent = await identity.identify();
        // Ожидание 1: После шага 2 в истории П1 появилось одно новое исходящее сообщение с 😀. Поле ввода очистилось.
        await expect.poll(() => visiblePayload(sent.getByTestId('message-text'), '😀')).toBe(true);
        await expect(f.chat.input).toHaveText('');
      });
    });
  });
});
