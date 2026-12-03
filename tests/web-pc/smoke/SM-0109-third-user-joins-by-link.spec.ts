// Источник: Ввод ручных tests, строка 0e589a6e-7fc5-4e72-a11d-1f76e0bca0d1
// Редакция: 24d6babfb647b69693981a649bdcb67154f6204f122fb4350c8e534380ef6ec1
import { expect, test } from '@playwright/test';
import { groupTile, openGroup } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';
import { readVisibleMessageTexts } from '../fixtures/channels/visible-message-payload';

test('SM-0109 Вступить в группу как П3', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, false, async f => {
    await test.step('1. В профиле П3 открыть скопированный адрес.', () => f.guest.goto(f.url));
    await test.step('2. Если предлагается вступить в показанную группу, подтвердить вступление.', async () => {
      await expect.poll(async () => await f.ui.modal.isVisible() || await groupTile(f.guest, f.name).isVisible()).toBe(true);
      if (await f.ui.modal.isVisible()) await f.ui.join.click();
    });
    await test.step('3. На П3 открыть чат.', () => openGroup(f.guest, f.name));
    await test.step('4. Сверить его название.', async () => {
      // Ожидание 1: После шага 4 у П3 открыт чат группы TEST_ с названием из приглашения.
      await expect(chatHeader(f.guest)).toHaveText(f.name);
      const contents = f.guest.getByTestId('chat-main').getByTestId('messages-list').getByTestId('message-text');
      await expect.poll(async () => (await readVisibleMessageTexts(contents)).filter(text => text === f.text))
        .toEqual([f.text]);
    });
  }, { verifyClipboard: true });
});
