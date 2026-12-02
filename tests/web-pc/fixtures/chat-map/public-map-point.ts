import { expect, type Page, type TestInfo, type Locator } from '@playwright/test';
import { openPeerChat, openAttachment, menuOption, withTestCleanup } from '../chat';
import { confirmedMessage, observeOwnSends } from './confirmed-message';

// Собор Василия Блаженного. Положение берётся из видимого слоя карты в EPSG:3857.
const landmark = { latitude: 55.75252, longitude: 37.62310 };
async function landmarkPoint(map: Locator) {
  return map.evaluate((el, place) => {
    const bounds = el.getBoundingClientRect();
    for (const tile of el.querySelectorAll<HTMLImageElement>('img.leaflet-tile-loaded')) {
      if (!(tile.complete && tile.naturalWidth > 0)) continue;
      const path = new URL(tile.src).pathname.match(/\/tiles\/(\d+)\/(\d+)\/(\d+)$/);
      if (!path) continue;
      const [, zoom, tileX, tileY] = path.map(Number);
      const scale = 2 ** zoom;
      const lat = place.latitude * Math.PI / 180;
      const fx = (place.longitude + 180) / 360 * scale - tileX;
      const fy = (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * scale - tileY;
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) continue;
      const rect = tile.getBoundingClientRect();
      const x = rect.left + fx * rect.width - bounds.left;
      const y = rect.top + fy * rect.height - bounds.top;
      if (x > 0 && y > 0 && x < bounds.width && y < bounds.height) return { x, y };
    }
    return null;
  }, landmark);
}

export function sameLandmark(link: string) {
  const q = new URL(link).searchParams.get('q')?.match(/^loc:([-\d.]+),([-\d.]+)$/);
  return !!q && Math.abs(Number(q[1])-landmark.latitude) < .0002 && Math.abs(Number(q[2])-landmark.longitude) < .0003;
}

export async function withPublicPoint(page: Page, testInfo: TestInfo,
  body: (f: { modal: Locator; address: string; send(): Promise<void>; identify(): Promise<Locator>; incoming(history: Locator): Locator }) => Promise<void>) {
  const transport = observeOwnSends(page);
  const chat = await openPeerChat(page);
  await page.context().setGeolocation({ latitude:55.751244, longitude:37.618423 });
  await page.context().grantPermissions(['geolocation'], { origin:new URL(page.url()).origin });
  const card = page.getByTestId('location-message-map');
  const map = page.getByTestId('location-select-map');
  const modal = page.getByTestId('modal').filter({ has: map });
  const identity = confirmedMessage(chat, transport);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await modal.isVisible()) await modal.getByTestId('cancel-location-button').click();
    await identity.cleanup();
  } }, async () => {
    await openAttachment(chat);
    await menuOption(page, 'Точка на карте').click();
    const header = modal.getByTestId('location-modal-header');
    // Техдолг: .leaflet-marker-icon; проверен: уникален и работает; собственная метка Leaflet выбора точки.
    await expect(map.locator('.leaflet-marker-icon')).toBeVisible();
    await expect.poll(() => landmarkPoint(map), { message: 'Необходим загруженный публичный картографический слой с участком Красной площади.' }).not.toBeNull();
    const point = await landmarkPoint(map);
    if (!point) throw Error('Ориентир отсутствует на видимом слое карты.');
    const original = (await header.innerText()).trim();
    await map.click({ position: point });
    await expect.poll(async () => (await header.innerText()).trim()).not.toBe(original);
    await expect(header).toHaveText(/\S{3}/);
    const address = (await header.innerText()).trim();
    await body({ modal, address, async send() {
    await identity.send(() => modal.getByTestId('send-location-button').click());
  }, async identify() {
    const row = await identity.identify();
    await expect(row.filter({ has: card })).toHaveCount(1);
    await expect(row.getByTestId('location-message-map')).toBeVisible();
    return row;
  }, incoming: identity.incoming });
  });
}
