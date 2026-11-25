// Источник: Ввод ручных tests, строка 9a89ea0f-31ec-4f2f-92d1-119df83f1c61
// Редакция: 65c2488a45e430f18aa8b3f54c7a52821456110a89c6253d5e48c2cd45775b8b
import { expect, test } from '@playwright/test';
import { withMeeting } from '../fixtures/conferences/revisions/c31b6507b8b801bc/session';
import { handControl, viewMember } from '../fixtures/conferences/revisions/b1299149e622a7a4/hand';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0067 Сравнить видимость поднятой руки у ведущего и рядового участника', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000);
  await withMeeting(browser, page, testInfo, { hands: false }, async f => {
    const hand = handControl(f.secondPage, f.group);
    const leader = await viewMember(page, f.group, 1);
    const guest = await viewMember(f.thirdPage!, f.group, 3);
    await expect.poll(hand.isUp).toBe(false);
    f.restore(() => hand.set(false));
    await expect(leader.indicator).toBeHidden();
    await expect(guest.indicator).toBeHidden();
    await test.step('1. На П2 поднять руку.', () => hand.set(true));
    await test.step('2. На П1 и на П3 сравнить индикацию у имени П2.', async () => {
      await expect(guest.row).toBeVisible();
      // Ожидание 1: После шага 2 ведущий П1 видит поднятую руку П2, у рядового участника П3 этот индикатор отсутствует.
      await expect(leader.indicator).toBeVisible();
      // П3 должен получить следующее изменение от ведущего, пока рука П2 поднята. У рядового П2 микрофон в модерируемом звонке недоступен.
      const microphone = await f.first.mediaOn('microphone');
      await expect.poll(guest.leaderMicrophoneOn).toBe(microphone);
      f.restore(() => f.first.setMedia('microphone', microphone));
      await f.first.setMedia('microphone', !microphone);
      await expect.poll(guest.leaderMicrophoneOn).toBe(!microphone);
      await expect.poll(hand.isUp).toBe(true);
      await expect(leader.indicator).toBeVisible();
      await expect(guest.row).toBeVisible();
      await expect(guest.indicator).toBeHidden();
      await expect(f.first.connected).toHaveText('3');
    });
  });
});
