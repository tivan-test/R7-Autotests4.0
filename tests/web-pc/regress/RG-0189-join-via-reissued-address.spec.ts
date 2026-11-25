// Источник: Ввод ручных tests, строка ea22e6d0-4d8d-4745-951f-149924273672
// Редакция: 3cb4e26573acde01afcae4c6e3efe43cca5a0fa2c968b0b8271239a9dbfa2c12
import { expect, test } from '@playwright/test';
import { groupTile } from '../fixtures/conferences/group';
import { invitationUi } from '../fixtures/group-permissions/group-access';
import { withInvitedGroup } from '../fixtures/group-invitations/invited-group';
import { replaceGroupLink } from '../fixtures/group-numbers/access-lifecycle';

test('RG-0189 Вступить в группу по новой ссылке, выданной взамен отозванной', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false, third: true }, async f => {
    const urls = await replaceGroupLink(page, f.name, await f.openOwnerPanel());
    const guest = f.third!;
    const ui = invitationUi(guest, f.name);
    await test.step('1. Открыть новый адрес в сессии П3.', async () => {
      await guest.goto(urls.current);
      await expect(ui.modal).toBeVisible();
      await expect(ui.join).toBeVisible();
    });
    await test.step('2. Подтвердить вступление в указанную группу.', async () => {
      await ui.join.click();
      // Ожидание 1: После шага 2 по новому адресу открыто приглашение в нужную группу. После подтверждения П3 видит её чат.
      await expect(groupTile(guest, f.name)).toHaveAttribute('data-state', 'active');
      await expect(guest.getByTestId('chat-main').getByTestId('chat-keyboard-input')).toBeVisible();
    });
  });
});
