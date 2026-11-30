// Источник: Ввод ручных tests, строка 358ebb2b-e054-4cda-8625-79f5a00be555
// Редакция: 4134b11ed5a42265c781a08f39c514fb6e03921d72fc8415c30f536e6bc66eb8
import { expect } from '@playwright/test';
import { test } from '../fixtures/calls-and-stickers/media-test';
import { withMeeting, prepareMedia, remoteVideo } from '../fixtures/conferences/revisions/c31b6507b8b801bc/session';

test('RG-0136 Проверить плитку без медиа при выключенном скрытии', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000);
  await withMeeting(browser, page, testInfo, { hide: false }, async f => {
    // Предусловие. П1 уже видит активное видео в плитке П2.
    const tile = await prepareMedia(f);
    await test.step('1. На П2 выключить и камеру, и микрофон.', async () => {
      await f.second.setMedia('camera', false);
      await f.second.setMedia('microphone', false);
    });
    await test.step('2. На П1 посмотреть сетку участников.', async () => {
      await f.first.setGrid(true);
      // Ожидание 1: После шага 2 П2 остаётся виден в сетке как участник без активного видео.
      await expect.poll(() => f.first.tileVisible(tile)).toBe(true);
      await expect.poll(() => remoteVideo(f.first.grid, tile)).toBe(false);
      await expect(f.first.connected).toHaveText('2');
    });
  });
});
