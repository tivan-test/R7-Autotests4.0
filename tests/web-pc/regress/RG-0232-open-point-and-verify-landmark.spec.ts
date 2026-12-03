// Источник: Ввод ручных tests, строка ce0dadf7-49d0-493b-959a-cf0c69d90906
// Редакция: 67d229449efa191a0c7c8aba5e7236382ca5a0ba8e70b6231aa804a55080ec06
import { messageClock } from '../fixtures/chat-map/message-clock';
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { withPublicPoint, sameLandmark } from '../fixtures/chat-map/public-map-point';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { peerView } from '../fixtures/chat-map/new-private-message';
import { mapApplication, renderedMapLayer } from '../fixtures/chat-map/rendered-map-layer';

test('RG-0232 Открытие присланной точки у П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    const history = await peerView(peer);
    await withPublicPoint(page, testInfo, async f => {
      await f.send();
      const own = await f.identify();
      const clock = await messageClock(own);
      expect(clock).toMatch(/\d{1,2}:\d{2}/);
      const row = f.incoming(history);
      await test.step('1. Найти карточку П1 по записанному адресу и времени.', async () => {
        await expect(row).toHaveClass(/\bincoming__/);
        expect(await messageClock(row)).toBe(clock);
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
          await popup.waitForLoadState('domcontentloaded');
          const reject=popup.getByRole('button',{name:/^(?:Отклонить все|Reject all|Alle ablehnen|Tout refuser)$/i});
          const consent=popup.waitForURL(current=>current.origin==='https://consent.google.com',{timeout:5000}).then(()=>true,()=>false);
          if(await consent) {
            await expect(reject).toBeVisible();
            await reject.click();
          }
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
          // В карточке выбранной метки Google Maps показывает её координаты, округлённые до 0,1 угловой секунды.
          const place = popup.getByRole('heading', { level: 1, name: /[°º]/ }).filter({visible:true});
          await expect(place).toBeVisible();
          const coordinates = (await place.innerText()).match(
            /(\d+)\s*[°º]\s*(\d+)\s*['′’]\s*(\d+(?:[.,]\d+)?)\s*["″”]\s*([NS])\s*[, ]*\s*(\d+)\s*[°º]\s*(\d+)\s*['′’]\s*(\d+(?:[.,]\d+)?)\s*["″”]\s*([EW])/i
          );
          if (!coordinates) throw Error('Карточка выбранного места не содержит широту и долготу метки.');
          const decimal = (degree:string,minute:string,second:string,direction:string) =>
            (Number(degree) + Number(minute)/60 + Number(second.replace(',','.'))/3600) * (/[SW]/i.test(direction) ? -1 : 1);
          expect(Math.abs(decimal(coordinates[1],coordinates[2],coordinates[3],coordinates[4])-lat)).toBeLessThan(.00003);
          expect(Math.abs(decimal(coordinates[5],coordinates[6],coordinates[7],coordinates[8])-lon)).toBeLessThan(.00003);
          let layer: Awaited<ReturnType<typeof renderedMapLayer>> | undefined;
          try {
            await expect.poll(async () => {
              layer = await renderedMapLayer(popup);
              return layer.rendered;
            }, { message: 'У выбранного места отрисован картографический слой, а не пустой canvas.' }).toBe(true);
          } finally {
            try {
              await testInfo.attach('RG-0232-map-layer', {
                body: JSON.stringify(layer ?? { rendered: false, unavailable: true }), contentType: 'application/json',
              });
              const application = mapApplication(popup);
              await testInfo.attach('RG-0232-map-before-close', {
                body: await (await application.count() === 1 ? application.screenshot() : popup.screenshot()), contentType: 'image/png',
              });
            } catch { /* Preserve the original map assertion if evidence capture is unavailable. */ }
          }
        });
      } finally {
        await popup.close();
      }
    });
  });
});
