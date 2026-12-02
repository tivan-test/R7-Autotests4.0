// Источник: Ввод ручных tests, строка a4e92320-0c44-4cf6-99b5-a27ab0bb2269
// Редакция: 67d6473492873897137bc5a72261330adbaafd2d05a17ccd0c7f83144e9cbd8d
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';
import { participantName } from '../fixtures/calls-and-stickers/call';

test('SM-0126 Выбрать сообщение для ответа и увидеть цитату в редакторе', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async peer => {
    const question = 'TEST_Вопрос_' + crypto.randomUUID();
    await sendGroupText(page, question);
    const message = groupMessage(peer, question);
    await message.openMenu();
    await test.step('1. Выбрать «Ответить».', async () => {
      await message.option('Ответить').click();
      // Ожидание 1: После шага 1 над редактором показано выбранное сообщение.
      const quotes = peer.getByTestId('chat-main').getByText(question,{exact:true}).filter({visible:true});
      await expect.poll(() => quotes.evaluateAll((texts,author) => texts.some(text => {
        const preview=text.closest('[class^="replyAttachment__"]');
        return preview && [...preview.querySelectorAll('[class^="content__"] > :first-child')]
          .some(name => name.checkVisibility({visibilityProperty:true,opacityProperty:true}) && name.textContent?.trim()===author);
      }),participantName(1))).toBe(true);
      await expect(message.editor).toBeEditable();
    });
  });
});
