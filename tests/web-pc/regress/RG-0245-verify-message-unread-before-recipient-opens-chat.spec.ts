// Источник: Ввод ручных tests, строка 33aa4ad5-8b43-4aad-8983-b1e9822f8b73
// Редакция: 5ab7434402b5cdd8e5438334b14bde6e6ef46b0faf5b1f69a889114e61e5cc9e
import { expect, test } from '@playwright/test';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { openPeerChat, withNewText } from '../fixtures/personal-messages/private-text';

test('RG-0245 Проверить отметку до прочтения собеседником', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    await peer.goto('/contacts');
    await expect(peer.getByTestId('users-search-input')).toBeVisible();
    const chat = await openPeerChat(page);
    await withNewText(chat, testInfo, async f => {
      const sent = await f.send();
      const menu = page.getByTestId('context-menu').filter({ visible: true });
      await test.step('1. П1 открыть меню отправленного сообщения.', async () => {
        await sent.getByTestId('message-bubble').click({ button: 'right' });
        // Ожидание 1: После шага 1 меню указывает, что собеседник ещё не прочитал сообщение.
        await expect(menu.getByText(/^\s*Ещ[её] не прочитано собеседником\s*$/)).toBeVisible();
        await expect(peer.getByTestId('users-search-input')).toBeVisible();
      });
    });
  });
});
