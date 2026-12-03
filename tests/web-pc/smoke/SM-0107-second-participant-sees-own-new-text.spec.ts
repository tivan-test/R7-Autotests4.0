// Источник: Ввод ручных tests, строка eef85ac3-be96-4b4a-9903-e66eb006d9e0
// Редакция: b4a821a896061bb62360897129b5945b18ddeb426a8611ee0117a0afe00839fa
import { expect, test } from '@playwright/test';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { openPeerChat, withNewText, secondChat } from '../fixtures/personal-messages/private-text';
import { readVisibleMessageTexts } from '../fixtures/channels/visible-message-payload';

test('SM-0107 П2 видит отправленный текст в своей личной переписке', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    await openPeerChat(page);
    const chat = await secondChat(peer);
    await withNewText(chat, testInfo, async f => {
      await test.step('1. П2 отправить уникальный текст с префиксом TEST_.', async () => {
        const sent = await f.send();
        // Ожидание 1: После шага 1 отправленный текст появился у П2 в истории.
        await expect(sent).toHaveClass(/\boutgoing__/);
        await expect.poll(() => readVisibleMessageTexts(sent.getByTestId('message-text'))).toEqual([f.text]);
      });
    });
  });
});
