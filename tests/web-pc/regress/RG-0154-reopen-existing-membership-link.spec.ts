// Источник: Ввод ручных tests, строка 14ef7a71-24ac-4f0a-aa46-decc393f6b85
// Редакция: 417a7a2358fe78c5bbdf00a59fcb0c3e37ad53650d5ac0860ea4445ea7ddfe16
import { expect, test } from '@playwright/test';
import { openGroup } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';

test('RG-0154 Повторно открыть ту же группу по ссылке', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, false, async f => {
    await f.guest.goto(f.url);
    await f.ui.join.click();
    await openGroup(f.guest, f.name);
    await expect(chatHeader(f.guest)).toHaveText(f.name);
    await f.guest.goto('/contacts');
    await test.step('1. В профиле П3 ещё раз открыть этот адрес.', async () => {
      await f.guest.goto(f.url);
      // Ожидание 1: После шага 1 у П3 открывается та же группа.
      await expect(chatHeader(f.guest)).toHaveText(f.name);
      await expect(f.guest.getByTestId('messages-list').getByTestId('message-text').filter({ hasText:f.text })).toBeVisible();
      await expect(f.ui.modal).toBeHidden();
    });
  });
});
