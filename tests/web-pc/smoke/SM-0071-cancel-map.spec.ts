// Источник: Ввод ручных tests, строка 5ea33566-e7d8-4166-bb32-011c250d0e7c
// Редакция: 6326610147a8b62541051bf6845472ad26007b20746e1e9d71d80e6a8de3c981
import { expect, test, type Locator } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { assertSameChat, withTestCleanup } from '../fixtures/chat';
import { dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { messageIds } from '../fixtures/chat-dialogs/empty-draft';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';

function visibleMapLayers(map: Locator) {
  return map.evaluate(container => {
    const view = container.getBoundingClientRect();
    const visibleImage = (selector: string) => [...container.querySelectorAll<HTMLImageElement>(selector)].some(image => {
      const box = image.getBoundingClientRect();
      return image.complete && image.naturalWidth > 0 && image.naturalHeight > 0 &&
        image.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        Math.min(box.right, view.right, innerWidth) > Math.max(box.left, view.left, 0) &&
        Math.min(box.bottom, view.bottom, innerHeight) > Math.max(box.top, view.top, 0);
    });
    return {
      streets: visibleImage('.leaflet-tile-pane img.leaflet-tile-loaded'),
      marker: visibleImage('.leaflet-marker-pane img.leaflet-marker-icon'),
    };
  });
}

test('SM-0071 Отменить выбор точки без перемещения метки', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  const socket=observeMessageCount(page);
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  const { chat, before: original } = await openPeerChatAtLatest(page, new URL(baseURL).origin);
  await expect.poll(socket.live).toBe(true);
  const initialSent=socket.sent();
  await page.context().setGeolocation({ latitude: 55.751244, longitude: 37.618423 });
  await page.context().grantPermissions(['geolocation'], { origin: new URL(page.url()).origin });
  expect(original.length, 'Последнее сообщение известно до открытия карты').toBeGreaterThan(0);
  const modal = page.getByTestId('modal').filter({ has: page.getByTestId('cancel-location-button') }).filter({ has: page.getByTestId('send-location-button') });
  const map = modal.getByTestId('location-select-map');
  const cancel = modal.getByRole('button', { name: /^отменить$/i });
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await modal.isVisible()) {
      await cancel.click();
      await expect(modal).toBeHidden();
      await assertSameChat(chat);
    }
    await dismissOpenMenus(chat);
  } }, async () => {
    await test.step('Предусловие. Открыть карту, дождаться улиц и начальной метки.', async () => {
      const menu = await openAttachmentMenu(chat);
      await menuOptionIn(menu, 'Точка на карте').click();
      await expect(modal).toBeVisible();
      // The client may wait up to 30 seconds for native geolocation before rendering its fallback map.
      await expect(map).toBeVisible({ timeout: 35_000 });
      await expect.poll(() => visibleMapLayers(map), { timeout: 20_000 }).toEqual({ streets: true, marker: true });
    });
    await test.step('1. Нажать «Отменить».', async () => {
      await cancel.click();
      // Ожидание 1: После шага 1 снова открыт личный чат. Нового сообщения с картой нет.
      await expect(modal).toBeHidden();
      await assertSameChat(chat);
      await expect.poll(async () => (await messageIds(chat)).at(-1)).toBe(original.at(-1));
      expect(socket.sent()).toBe(initialSent);
    });
  });
});
