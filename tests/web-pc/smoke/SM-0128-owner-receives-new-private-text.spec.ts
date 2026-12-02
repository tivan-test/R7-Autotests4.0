// Источник: Ввод ручных tests, строка 2b3de19e-bf9b-456e-8a73-e1a3f35a6c1f
// Редакция: b90e41b47b166dae7c52ad7bfd52f9bc2b7f8a36e062c5bd5344943d0560d5a7
import { expect, test } from '@playwright/test';
import { withPair, participantName } from '../fixtures/calls-and-stickers/call';
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { secondChat, withNewText, openPeerChat } from '../fixtures/personal-messages/private-text';

test('SM-0128 П1 получает личное сообщение от П2', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser,page,async second => {
    const origin=await secondChat(second);
    await page.goto('/contacts');
    await withNewText(origin,testInfo,async f => {
      await f.send();
      await test.step('1. На П1 открыть личный чат с П2.', async () => {
        const chat=await openPeerChat(page);
        const incoming=f.identity.incoming(chat.history);
        // Ожидание 1: После шага 1 тот же текст виден у П1 в личном чате с П2.
        await expect(chat.chat.getByTestId('chat-name')).toHaveText(participantName(2));
        await expect(incoming).toHaveClass(/\bincoming__/);
        await expect.poll(() => visiblePayload(incoming.getByTestId('message-text'),f.text)).toBe(true);
        await expect(incoming).toBeVisible();
      });
    });
  });
});
