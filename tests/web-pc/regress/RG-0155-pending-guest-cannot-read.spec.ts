// Источник: Ввод ручных tests, строка 6f2cc077-f322-4550-bf33-97fefebc2266
// Редакция: 5f3142fb207e761644f6aba661d967437f0d17c1d2ec14cb60f5ddae9392e520
import { expect, test } from '@playwright/test';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';

test('RG-0155 Увидеть у П3 ожидающую заявку без доступа к сообщениям', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, true, async f => {
    await test.step('1. В профиле П3 открыть адрес и подать заявку на вступление в эту группу.', () => f.submit());
    await test.step('2. На П3 попробовать открыть переписку по тому же адресу.', async () => {
      await f.guest.goto(f.url);
      // Ожидание 1: После шага 2 П3 видит, что заявка ожидает решения, и не получает доступ к сообщениям группы.
      await expect(f.ui.pending).toBeVisible();
      await expect(f.guest.getByTestId('messages-list').getByTestId('message-text').filter({ hasText:f.text })).toBeHidden();
      await expect(f.guest.getByTestId('chat-keyboard-input')).toBeHidden();
    });
  });
});
