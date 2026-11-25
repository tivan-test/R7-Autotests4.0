// Источник: Ввод ручных tests, строка ce0dadf7-49d0-493b-959a-cf0c69d90906
// Редакция: 67d229449efa191a0c7c8aba5e7236382ca5a0ba8e70b6231aa804a55080ec06
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { withPublicPoint, sameLandmark } from '../fixtures/chat-map/public-map-point';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { peerView } from '../fixtures/chat-map/new-private-message';

test('RG-0232 Открытие присланной точки у П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    const history = await peerView(peer);
    await withPublicPoint(page, testInfo, async f => {
      await f.send();
      const own = await f.identify();
      const clock = (await own.getByTestId('message-status-send-time').innerText()).trim();
      expect(clock).toMatch(/\d{1,2}:\d{2}/);
      const row = f.incoming(history);
      await test.step('1. Найти карточку П1 по записанному адресу и времени.', async () => {
        await expect(row).toHaveClass(/\bincoming__/);
        await expect(row.getByTestId('message-status-send-time')).toHaveText(clock);
        await expect.poll(() => visiblePayload(row.getByTestId('message-text'), f.address)).toBe(true);
      });
      const card = row.getByTestId('location-message-map');
      const url = (await card.getAttribute('href'))!;
      const cardUrl = new URL(url);
      expect(['https://www.google.com','https://maps.google.com']).toContain(cardUrl.origin);
      expect(cardUrl.pathname).toMatch(/^\/(?:maps(?:\/.*)?)?$/);
      expect(sameLandmark(url)).toBe(true);
      const popup = await test.step('2. Нажать на карту в этой карточке.', async () => {
        const opened = peer.waitForEvent('popup');
        await card.click();
        return opened;
      });
      try {
        await test.step('3. В открытом просмотре сверить положение метки с ориентиром П1.', async () => {
          // Сервер карты может нормализовать ссылку loc: в путь /maps/place с десятичными координатами.
          const q = new URL(url).searchParams.get('q')!.replace('loc:', '');
          const [lat, lon] = q.split(',').map(Number);
          // Ожидание 1: После шага 3 у П2 открылась карта отправленного места. Метка стоит у того же ориентира, который выбрал П1.
          await expect(popup).toHaveURL(current => {
            if (!['https://www.google.com','https://maps.google.com'].includes(current.origin) || !/^\/(?:maps(?:\/.*)?)?$/.test(current.pathname)) return false;
            if (sameLandmark(current.href)) return true;
            const decoded = decodeURIComponent(current.href);
            const pairs = [...decoded.matchAll(/(?:@|place\/|!3d)([\d.-]+)(?:,|!4d)([\d.-]+)/g)];
            return pairs.some(([, a, b]) => Math.abs(Number(a)-lat)<.0002 && Math.abs(Number(b)-lon)<.0003);
          });
          const map = popup.getByRole('main').or(popup.getByRole('region', { name: /карта|map/i })).filter({ visible: true });
          await expect(map).not.toHaveCount(0);
          const marker = popup.getByRole('button', { name: /собор Василия Блаженного|Saint Basil|Dropped pin|Установленная метка/i })
            .or(popup.getByRole('img', { name: /собор Василия Блаженного|Saint Basil|Dropped pin|Установленная метка/i })).filter({ visible: true });
          await expect(marker).not.toHaveCount(0);
        });
      } finally { await popup.close(); }
    });
  });
});
