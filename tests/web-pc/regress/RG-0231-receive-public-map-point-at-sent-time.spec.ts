// Источник: Ввод ручных tests, строка 57b82eee-318a-48b4-a91d-315a532d0b2a
// Редакция: 76db224712893e7cab89507326601ce6047277c67404313045bcf427dad831e7
import { messageClock } from '../fixtures/chat-map/message-clock';
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { withPublicPoint, sameLandmark } from '../fixtures/chat-map/public-map-point';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { latestPeerHistory } from '../fixtures/personal-messages/latest-peer-history';

test('RG-0231 Получение точки на карте у П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  await withPair(browser, page, async peer => {
    const history = await latestPeerHistory(peer, new URL(baseURL).origin);
    await withPublicPoint(page, testInfo, async f => {
      await f.send();
      const own = await f.identify();
      const clock = await messageClock(own);
      expect(clock).toMatch(/\d{1,2}:\d{2}/);
      const row = f.incoming(history);
      await test.step('1. Найти входящее сообщение от П1 по времени отправки.', async () => {
        await expect(row).toHaveClass(/\bincoming__/);
        expect(await messageClock(row)).toBe(clock);
      });
      await test.step('2. Сверить адрес в карточке с адресом, записанным П1.', async () => {
        // Ожидание 1: После шага 2 П2 видит входящую карточку с картой от П1. Адрес совпадает с отправленным.
        await expect.poll(() => visiblePayload(row.getByTestId('message-text'), f.address)).toBe(true);
        await expect(row.getByTestId('location-message-map').getByRole('img')).toBeVisible();
        expect(sameLandmark((await row.getByTestId('location-message-map').getAttribute('href'))!)).toBe(true);
      });
    });
  });
});
