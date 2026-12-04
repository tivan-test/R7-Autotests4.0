import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, assertSameChat, withTestCleanup, type PeerChat } from '../../../chat';
import { openAttachmentMenu, menuOptionIn } from '../../../attachment-ui';
import { observeMessageCount } from '../../../personal-messages/observe-message-count';
import { messageIds, readHistory } from '../../../chat-dialogs/empty-draft';

export const sites = {
  ilyinka: { lat: 55.7542976, lon: 37.6240923 },
  varvarka: { lat: 55.7524410, lon: 37.6256987 },
  basil: { lat: 55.75252, lon: 37.62310 },
};
type Site = keyof typeof sites;
type XY = { x: number; y: number };
export function distance(a: XY, b: XY) { return Math.hypot(a.x - b.x, a.y - b.y); }

async function frame(map: Locator) {
  return map.evaluate((el, landmarks) => {
    const rect = el.getBoundingClientRect(), cx = rect.left+rect.width/2, cy = rect.top+rect.height/2;
    // Leaflet keeps decoded old levels underneath the current one while tiles load.
    // Its _updateLevels gives the current level the unique highest z-index, also on zoom-out.
    const layers = [...el.querySelectorAll<HTMLElement>('.leaflet-tile-pane > .leaflet-layer')].filter(layer =>
      layer.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    if (layers.length !== 1) return null;
    const levels = [...layers[0].children].filter((level): level is HTMLElement =>
      level instanceof HTMLElement && level.classList.contains('leaflet-tile-container'));
    const priorities = levels.map(level => Number(getComputedStyle(level).zIndex));
    if (!levels.length || priorities.some(priority => !Number.isFinite(priority))) return null;
    const highest = Math.max(...priorities);
    const active = levels.filter((_, index) => priorities[index] === highest);
    if (active.length !== 1 || !active[0].checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    const tiles = [...active[0].querySelectorAll<HTMLImageElement>('img.leaflet-tile-loaded')].filter(tile => {
      const r = tile.getBoundingClientRect();
      return tile.complete && tile.naturalWidth > 0 && tile.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.width > 0 && r.height > 0;
    });
    for (const tile of tiles) {
      const r = tile.getBoundingClientRect(), path = new URL(tile.src).pathname.match(/\/tiles\/(\d+)\/(\d+)\/(\d+)(?:\.png)?$/);
      if (!path || cx<r.left || cx>=r.right || cy<r.top || cy>=r.bottom) continue;
      const [z, tx, ty] = path.slice(1).map(Number);
      const scale = 2**z;
      const project = (p: { lat: number; lon: number }) => ({
        x: r.left + ((p.lon+180)/360 * scale - tx)*r.width,
        y: r.top + ((1-Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)/2 * scale - ty)*r.height,
      });
      const points = { ilyinka: project(landmarks.ilyinka), varvarka: project(landmarks.varvarka), basil: project(landmarks.basil) };
      const loadedAt = (point: {x: number;y: number}) => tiles.some(t => { const b=t.getBoundingClientRect(); return b.left <= point.x && point.x < b.right && b.top <= point.y && point.y < b.bottom; });
      const inViewport = (p: {x: number; y: number}) => p.x > rect.left && p.x < rect.right && p.y > rect.top && p.y < rect.bottom && loadedAt(p);
      if (!Object.values(points).every(inViewport)) continue;
      const west = ((rect.left-r.left)/r.width + tx)/scale*360-180;
      const east = ((rect.right-r.left)/r.width + tx)/scale*360-180;
      return { points, west, east, span: east-west, z, width: rect.width, height: rect.height, left: rect.left, top: rect.top };
    }
    return null;
  }, sites);
}

export async function readMapFrame(map: Locator) {
  let state: Awaited<ReturnType<typeof frame>> = null;
  await expect.poll(async () => state = await frame(map), {
    timeout: 20_000, message: 'Загружены улицы и координаты двух видимых перекрёстков Москвы',
  }).not.toBeNull();
  if (!state) throw Error('Видимый слой карты изменился при чтении.');
  return state as NonNullable<Awaited<ReturnType<typeof frame>>>;
}

export async function withMap(page: Page, testInfo: TestInfo, body: (m: Awaited<ReturnType<typeof mapTools>>) => Promise<void>,
  prepareHistory?: () => Promise<{ chat: PeerChat; before: string[] }>) {
  const socket = observeMessageCount(page);
  const prepared = prepareHistory ? await prepareHistory() : undefined;
  const chat = prepared?.chat ?? await openPeerChat(page);
  await expect.poll(socket.live).toBe(true);
  const initialSent = socket.sent();
  const baseline = prepared?.before ?? await readHistory(chat);
  await page.context().setGeolocation({ latitude: 55.751244, longitude: 37.618423 });
  await page.context().grantPermissions(['geolocation'], { origin: new URL(page.url()).origin });
  const map = page.getByTestId('location-select-map');
  const modal = page.getByTestId('modal').filter({ has: map });
  const cancel = modal.getByTestId('cancel-location-button');
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await modal.isVisible()) await cancel.click();
    await assertSameChat(chat);
  } }, async () => {
    const menu = await openAttachmentMenu(chat);
    await menuOptionIn(menu,'Точка на карте').click();
    const tools = await mapTools(map, modal, async () => {
      expect(baseline.length,'До выбора известна последняя запись переписки').toBeGreaterThan(0);
      await assertSameChat(chat);
      await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(baseline.at(-1));
      expect(socket.sent()).toBe(initialSent);
    });
    await body(tools);
  });
}
async function mapTools(map: Locator, modal: Locator, sameHistory: () => Promise<void>) {
  const page = map.page();
  const address = modal.getByTestId('location-modal-header');
  const confirm = modal.getByTestId('send-location-button');
  // Техдолг: .leaflet-marker-icon; проверен: уникален и работает; LocationSelectModal использует одну draggable-метку Leaflet.
  const marker = map.locator('.leaflet-marker-icon');
  // Техдолг: .leaflet-control-zoom-in; проверен: уникален и работает; штатный MapControlZoom Leaflet.
  const plus = map.locator('.leaflet-control-zoom-in');
  // Техдолг: .leaflet-control-zoom-out; проверен: уникален и работает; штатный MapControlZoom Leaflet.
  const minus = map.locator('.leaflet-control-zoom-out');
  await expect(marker).toBeVisible();
  await expect(confirm).toBeEnabled();
  const read = () => readMapFrame(map);
  await read();
  async function pin() {
    const r = await marker.boundingBox();
    if (!r) throw Error('Метка карты отсутствует.');
    return { x: r.x+r.width*27/55, y: r.y+r.height*43/65 };
  }
  async function dragTo(site: Site) {
    await expect(address).toHaveText(/.{5}/, { timeout:15_000 });
    const previous = (await address.innerText()).trim();
    const state = await read(), from = await pin(), target = state.points[site];
    await page.mouse.move(from.x,from.y-10); await page.mouse.down();
    try { await page.mouse.move(target.x,target.y-10,{ steps: 18 }); } finally { await page.mouse.up(); }
    await expect.poll(async () => distance(await pin(), (await read()).points[site])).toBeLessThan(8);
    await expect.poll(async () => {
      const value = (await address.innerText()).trim();
      return value.length > 4 && value !== previous;
    }, { timeout:15_000, message:'Появился адрес перемещённой метки' }).toBe(true);
    await expect(confirm).toBeEnabled();
    const saved = (await address.innerText()).trim();
    expect(saved.length).toBeGreaterThan(4);
    return saved;
  }
  return { map, modal, address, plus, minus, marker, read, pin, dragTo, sameHistory, cancel: modal.getByTestId('cancel-location-button') };
}
