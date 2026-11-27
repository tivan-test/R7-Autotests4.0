// Источник: Ввод ручных tests, строка 6dce1714-68ff-4b07-bc63-3f96f8fdcb4a
// Редакция: e13ca9c31ee06033f6dfbb445ff569875c5c6d672a9acf672ef4b3eec3c5fb27
import { expect, test } from '@playwright/test';
import { withClosedGroup, controlMessage } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { observeCallReactionAttempt } from '../fixtures/calls-and-stickers/call-reactions';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { conference } from '../fixtures/calls-and-stickers/revisions/27cdda669d13b44b/group-call';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0142 Проверить запрет реакции в звонке при разрешённых реакциях в чате', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, { chatReactions: true, requireMedia: true }, async group => {
    await controlMessage(page, group);
    await group.start();
    const call = conference(group.peer, group.name);
    await test.step('1. На П2 открыть панель управления звонком.', async () => {
      await call.view.hover();
      await expect(call.connected).toHaveText('2');
      // Техдолг: .js-tools-microphone; проверен: уникален и работает; CallControlBlock, видимое управление обычным звонком.
      await expect(call.view.locator('.js-tools-microphone')).toBeVisible();
    });
    await test.step('2. Проверить доступность отправки реакции.', async () => {
      // Ожидание 1: После шага 2 отправить реакцию в этом звонке П2 не может.
      const attempt = await observeCallReactionAttempt(call.view, conference(page, group.name).view, participantName(2));
      expect(attempt.paletteAppeared, 'Нажатие не открывает панель реакций звонка').toBe(false);
      expect(attempt.recipientReactionAppeared, 'На стороне П1 не появилась реакция П2').toBe(false);
    });
  });
});
