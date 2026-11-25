// Источник: Ввод ручных tests, строка 11fb0b24-f508-4f81-97f2-9cb81c6ce9c7
// Редакция: 2317746861cb18309ad1447d9118f15a1330f65ca71b31f3677461e316dac80f
import { expect, test } from '@playwright/test';
import { withClosedGroup, controlMessage } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { openDetails } from '../fixtures/group-reactions/revisions/a27092d9f5b9bdbf/details';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0137 Увидеть реакцию П2 в чате при запрещённых реакциях в звонке', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, { chatReactions: true, requireMedia: true }, async group => {
    const { mine, theirs } = await controlMessage(page, group);
    await test.step('1. На П2 поставить реакцию на контрольное сообщение.', () => theirs.select('🔥'));
    await test.step('2. На П1 посмотреть это сообщение.', async () => {
      // Ожидание 1: После шага 2 у сообщения П1 видна реакция П2.
      await mine.count('🔥', 1);
      await mine.open();
      const view = await openDetails(mine);
      await view.tab('🔥').click();
      await view.exact([2]);
      await expect(view.names).toHaveText(participantName(2));
    });
  });
});
