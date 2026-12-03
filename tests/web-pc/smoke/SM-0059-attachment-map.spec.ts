// Источник: Ввод ручных tests, строка 9429dded-7a35-466f-96ac-f5d3f31ac640
// Редакция: 3a1b81750361681b8dbcb4a8f5ef65a95268a32bf636ed76f15001d41604effa
import { expect, test, type Locator } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';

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

test('SM-0059 Открыть карту из меню скрепки', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с П2 и проверить пустое поле.', () =>
    openPeerChat(page));
  await page.context().setGeolocation({ latitude: 55.751244, longitude: 37.618423 });
  await page.context().grantPermissions(['geolocation'], { origin: new URL(page.url()).origin });
  const modal = page.getByTestId('modal').filter({ has: page.getByTestId('cancel-location-button') }).filter({ has: page.getByTestId('send-location-button') });
  const map = modal.getByTestId('location-select-map');
  const cancel = modal.getByRole('button', { name: /^отменить$/i });
  await expect(modal).toBeHidden();
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await modal.isVisible()) {
      await cancel.click();
      await expect(modal).toBeHidden();
      await assertSameChat(chat);
    }
    await dismissOpenMenus(chat);
  } }, async () => {
    const menu = await test.step('Предусловие. Открыть меню скрепки.', () => openAttachmentMenu(chat));
    await test.step('1. Нажать «Точка на карте» и дождаться, пока появятся улицы и метка.', async () => {
      await menuOptionIn(menu, 'Точка на карте').click();
      // Ожидание 1: После шага 1 открылась карта с меткой, кнопками «Отменить» и «Отправить».
      await expect(modal).toBeVisible();
      // The client may wait up to 30 seconds for native geolocation before rendering its fallback map.
      await expect(map).toBeVisible({ timeout: 35_000 });
      await expect.poll(() => visibleMapLayers(map), { timeout: 20_000 }).toEqual({ streets: true, marker: true });
      await expect(cancel).toBeVisible();
      await expect(modal.getByRole('button', { name: /^отправить$/i })).toBeVisible();
    });
    await test.step('Постусловие. Закрыть карту кнопкой «Отменить».', async () => {
      await cancel.click();
      await expect(modal).toBeHidden();
      await assertSameChat(chat);
    });
  });
});
