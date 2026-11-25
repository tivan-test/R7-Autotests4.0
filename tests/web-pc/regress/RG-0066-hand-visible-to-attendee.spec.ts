// Источник: Ввод ручных tests, строка 57822aa4-6b29-4bb1-add1-6c23045879b1
// Редакция: 7262d29b3e1f3490b42330f478003b3d2aca17f45d9b33576f0291afb99e40d3
import { expect, test } from '@playwright/test';
import { withMeeting } from '../fixtures/conferences/revisions/c31b6507b8b801bc/session';
import { handControl, viewMember } from '../fixtures/conferences/revisions/b1299149e622a7a4/hand';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0066 Увидеть поднятую руку П2 в сессии рядового участника П3', {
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
    await test.step('1. На П2 нажать кнопку поднятия руки.', () => hand.set(true));
    await test.step('2. На П3 посмотреть индикатор у имени П2 в звонке.', async () => {
      await expect(guest.row).toBeVisible();
      // Ожидание 1: После шага 2 обычный участник П3 видит поднятую руку П2.
      await expect(guest.indicator).toBeVisible();
      await expect(f.first.connected).toHaveText('3');
    });
  });
});
