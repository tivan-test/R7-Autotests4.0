// Источник: Ввод ручных tests, строка 4cf443b5-5854-4a91-85b7-4e88ca089a3c
// Редакция: 166fd29c72a6d4c0b60d6a3ebdc851d5bbff5498ae203bf01097d24ba5df9976
import { expect, test } from '@playwright/test';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { latestPeerHistory } from '../fixtures/personal-messages/latest-peer-history';
import { stickerImage } from '../fixtures/personal-messages/revisions/ced2697c23d8abcc/sent-sticker';
import { differentStickerDrawings } from '../fixtures/personal-messages/sticker-drawing';
import { withOrderedStickers } from '../fixtures/personal-messages/ordered-sticker-selection';

test('RG-0249 Получить у П2 стикеры MONSTER и PANDA в порядке отправки', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  await withPair(browser, page, async peer => {
    const history = await latestPeerHistory(peer, new URL(baseURL).origin);
    await withOrderedStickers(page, testInfo, async f => {
      const monster = await f.select('MONSTER');
      await monster.press();
      const panda = await f.select('PANDA');
      expect(differentStickerDrawings(monster.key, panda.key), 'Выбраны два разных видимых рисунка').toBe(true);
      await panda.press();
      await test.step('1. Сравнить два последних входящих стикера П1 по порядку и рисункам.', async () => {
        const first = monster.identity.incoming(history);
        const second = panda.identity.incoming(history);
        await expect(first).toHaveClass(/\bincoming__/);
        await expect(second).toHaveClass(/\bincoming__/);
        // Ожидание 1: После шага 1 П2 видит два отдельных сообщения. Первым пришёл выбранный рисунок MONSTER, следующим — выбранный рисунок PANDA.
        await stickerImage(first, monster.key);
        await stickerImage(second, panda.key);
        const expected = [await first.getAttribute('id'), await second.getAttribute('id')];
        expect(expected[0]).not.toBe(expected[1]);
        const actual = await history.getByTestId('message-bubble-wrapper').evaluateAll(rows =>
          rows.filter(row => row.getAttribute('data-option') === 'sticker' && /\bincoming__/.test(row.className)).map(row => row.id).slice(-2));
        expect(actual).toEqual(expected);
        await testInfo.attach('confirmed-incoming-stickers-P2', {
          body: await peer.screenshot({ fullPage: false }), contentType: 'image/png',
        });
      });
    });
  });
});
