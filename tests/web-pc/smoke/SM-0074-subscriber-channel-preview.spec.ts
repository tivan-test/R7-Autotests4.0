// Источник: Ввод ручных tests, строка 901dddaf-3a81-498d-8e27-08db36bbe256
// Редакция: e8303c88d83f842039d78ceb05ef5e9085c78a5f0716d23f2cd1c214026948df
import { expect, test } from '@playwright/test';
import { channelTile, withPublishedChannel } from '../fixtures/channels/published-channel';

test('SM-0074 Текст публикации на строке канала у подписчика', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, true, 'TEST_Анонс', async (second, name, text) => {
    const tile = channelTile(second, name);
    await test.step('1. На П2 найти этот канал в списке «Чаты».', async () => {
      await expect(tile.getByTestId('chat-name')).toHaveText(name);
    });
    await test.step('2. Посмотреть строку, оставив канал закрытым.', async () => {
      await expect(tile).not.toHaveAttribute('data-state', 'active');
      // Ожидание 1: После шага 2 под названием канала у П2 отображается текст только что опубликованного анонса.
      await expect(tile.getByTestId('message-preview-text')).toBeVisible();
      await expect(tile.getByTestId('message-preview-text')).toHaveText(text);
      await expect(tile).not.toHaveAttribute('data-state', 'active');
    });
  });
});
