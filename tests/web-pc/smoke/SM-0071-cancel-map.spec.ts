// Источник: Ввод ручных tests, строка 5ea33566-e7d8-4166-bb32-011c250d0e7c
// Редакция: 6326610147a8b62541051bf6845472ad26007b20746e1e9d71d80e6a8de3c981
import { expect, test, type Locator } from '@playwright/test';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';
import { messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';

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
}, async ({ page }, testInfo) => {
  const socket=observeMessageCount(page);
  const chat = await openPeerChat(page);
  await expect.poll(socket.live).toBe(true);
  const initialSent=socket.sent();
  const original = await readHistory(chat);
  expect(original.length, 'Последнее сообщение известно до открытия карты').toBeGreaterThan(0);
  const modal = page.getByTestId('modal').filter({ has: page.getByTestId('location-select-map') });
  const map = modal.getByTestId('location-select-map');
  const cancel = modal.getByRole('button', { name: /^отменить$/i });
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await modal.isVisible()) await cancel.click();
    await dismissOpenMenus(chat);
  } }, async () => {
    await test.step('Предусловие. Открыть карту, дождаться улиц и начальной метки.', async () => {
      const menu = await openAttachmentMenu(chat);
      await menuOptionIn(menu, 'Точка на карте').click();
      await expect(map).toBeVisible();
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
