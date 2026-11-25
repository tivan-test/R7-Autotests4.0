// Источник: Ввод ручных tests, строка f6adf439-80ca-442f-ac71-6ef2053fd579
// Редакция: 7948db9f9c56a308802535fb723f49127df99e12b393de7f8006dc044fec017f
import { expect, test } from '@playwright/test';
import { withMeeting } from '../fixtures/conferences/revisions/dabcb26def6cf44a/session';
import { handControl, viewMember } from '../fixtures/conferences/revisions/890881b0f583ee18/hand';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0068 Увидеть у П3 исчезновение индикатора после того, как П2 опустил руку', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000);
  await withMeeting(browser, page, testInfo, { hands: true }, async f => {
    const hand = handControl(f.secondPage, f.group);
    const leader = await viewMember(page, f.group, 1);
    const guest = await viewMember(f.thirdPage!, f.group, 3);
    await expect.poll(hand.isUp).toBe(false);
    f.restore(() => hand.set(false));
    await expect(leader.indicator).toBeHidden();
    await expect(guest.indicator).toBeHidden();
    await hand.set(true);
    await expect(guest.indicator).toBeVisible();
    await test.step('1. На П2 опустить руку.', () => hand.set(false));
    await test.step('2. Проверить ту же строку на П3.', async () => {
      await expect(guest.row).toBeVisible();
      // Ожидание 1: После шага 2 индикатор у П2 исчезает на П3.
      await expect(guest.indicator).toBeHidden();
      await expect(f.first.connected).toHaveText('3');
    });
  });
});
