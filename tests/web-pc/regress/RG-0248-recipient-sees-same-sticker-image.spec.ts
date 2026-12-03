// Источник: Ввод ручных tests, строка 92083856-3cde-4690-b1e1-84b72241f74f
// Редакция: 83c276562e302cb44b8d864d2ad3ea27210875b0daaa07db41847f6cf8f09682
import { expect, test } from '@playwright/test';
import { messageClock } from '../fixtures/chat-map/message-clock';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { latestPeerHistory } from '../fixtures/personal-messages/latest-peer-history';
import { withStickers, stickerImage } from '../fixtures/personal-messages/revisions/ced2697c23d8abcc/sent-sticker';

test('RG-0248 Получение выбранного стикера у П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  await withPair(browser, page, async peer => {
    const history = await latestPeerHistory(peer, new URL(baseURL).origin);
    await withStickers(page, testInfo, '', async f => {
      const item = await f.select('MONSTER');
      await item.press();
      const sent = await item.identity.identify();
      const time = await messageClock(sent);
      expect(time).toMatch(/\d{1,2}:\d{2}/);
      const incoming = item.identity.incoming(history);
      await test.step('1. Найти входящий стикер П1 по времени сообщения.', async () => {
        await expect(incoming).toHaveClass(/\bincoming__/);
        expect(await messageClock(incoming)).toBe(time);
      });
      await test.step('2. Сравнить изображение у П2 с отправленным на П1.', async () => {
        // Ожидание 1: После шага 2 у П2 загрузился тот же рисунок, включая записанную отличительную деталь. Стикер показан во входящем сообщении от П1.
        await expect(incoming).toHaveAttribute('data-option', 'sticker');
        await stickerImage(incoming, item.key);
      });
    });
  });
});
