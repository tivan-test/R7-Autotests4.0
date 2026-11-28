// Источник: Ввод ручных tests, строка 1967995d-6f3f-4596-b525-27a232846431
// Редакция: cf1649efeb674e3b08d2d8fed12a3de1fa5b0e80ff463384d4c0534fa53390de
import { expect, test } from '@playwright/test';
import { withClosedGroup, controlMessage } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { conference } from '../fixtures/calls-and-stickers/revisions/27cdda669d13b44b/group-call';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0141 Увидеть реакцию П2 в звонке при запрещённых реакциях в чате', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, { chatReactions: false, requireMedia: true }, async group => {
    await controlMessage(page, group);
    await group.start();
    const second = conference(group.peer, group.name);
    // Техдолг: .js-tools-reactions; проверен: уникален и работает; CallControlBlock, нужен testid реакций звонка.
    const action = second.view.locator('.js-tools-reactions');
    // Техдолг: .reactions-panel-container; проверен: уникален и работает; CallReactionsPanel, нужен testid панели.
    const panel = group.peer.locator('.reactions-panel-container').filter({ visible: true });
    const sent = conference(page, group.name).view.getByTestId('reaction-nameplate').filter({ hasText: participantName(2) });
    await expect(sent).toBeHidden();
    let chosen = '';
    await test.step('1. На П2 выбрать реакцию в панели звонка.', async () => {
      await action.click();
      await expect(panel).toHaveCount(1);
      await expect(panel).toBeVisible();
      const buttons = panel.getByRole('listitem').getByRole('button').filter({ hasText: /\p{Extended_Pictographic}/u });
      await expect.poll(() => buttons.count(), { message: 'В панели завершилась загрузка реакций' }).toBeGreaterThan(0);
      const controls = await buttons.all();
      expect(controls.length).toBeGreaterThan(0);
      chosen = (await controls[0].innerText()).trim();
      expect(chosen).toMatch(/\p{Extended_Pictographic}/u);
      await controls[0].click();
    });
    await test.step('2. Посмотреть звонок со стороны П1.', async () => {
      // Ожидание 1: После шага 2 П1 видит реакцию, отправленную П2 в звонке.
      await expect(sent).toBeVisible();
      await expect(sent).toHaveText(participantName(2));
      await expect.poll(() => sent.evaluate(el => el.previousElementSibling?.textContent?.trim())).toBe(chosen);
    });
  });
});
