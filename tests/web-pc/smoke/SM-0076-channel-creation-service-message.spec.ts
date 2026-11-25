// Источник: Ввод ручных tests, строка 566fe9f0-180a-462f-80b7-309004ed2cb5
// Редакция: 656faab8f9afbbbba3b5674ed9a15960257dbe368a8ada76b67121dd8403b010
import { expect, test } from '@playwright/test';
import { openChannel, withOwnedChannel } from '../fixtures/channels/owned-channel';

test('SM-0076 Увидеть служебную запись о создании информационного канала', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withOwnedChannel(browser, page, testInfo, true, async channel => {
    await test.step('1. Нажать «Создать».', () => channel.submit());
    await test.step('2. Если открылось приглашение, нажать «Закрыть». В «Чатах» открыть канал по заданному названию.', async () => {
      await channel.closeInvite();
      await openChannel(page, channel.name);
      // Ожидание 1: После шага 2 в истории канала отображается служебное сообщение о его создании.
      const service = page.getByTestId('messages-list').getByTestId('message-bubble-wrapper')
        .and(page.locator('[data-option="service"]')).filter({ hasText: /(?:созда[лн][^.!?]*канал|канал[^.!?]*создан)/i });
      await expect(service).toBeVisible();
    });
  });
});
