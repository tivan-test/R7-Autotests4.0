// Источник: Ввод ручных tests, строка a4cdb321-b105-441d-84cf-8943f27472c5
// Редакция: 79560b719dee898146422f4d9a2565117cd29c2603075fe3972fe47eca014e3d
import { expect, test } from '@playwright/test';
import { groupTile } from '../fixtures/conferences/group';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { withInvitedGroup, accessPanel, extensionDigits, fullAddress } from '../fixtures/group-invitations/invitation-checks';

test('RG-0167 Проверить доступ П3 по отозванной ссылке', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true, third: true }, async f => {
    const guest = f.third!;
    const info = await f.openOwnerPanel();
    const ui = accessPanel(info);
    const url = await fullAddress(ui.url);
    const digits = await extensionDigits(ui.digits);
    await f.peer.goto(url);
    await expect(groupTile(f.peer, f.name)).toHaveAttribute('data-state', 'active');
    await expect(f.peer.getByTestId('chat-main').getByTestId('chat-keyboard-input')).toBeVisible();
    await ui.address.click();
    await ui.action('delete-link').click();
    const confirm = page.getByTestId('modal').filter({
      has: page.getByText('Вы действительно хотите удалить ссылку?', { exact: true }),
      visible: true,
    });
    await expect.poll(async () => await confirm.isVisible() || (await ui.address.count()) === 0).toBe(true);
    if (await confirm.isVisible()) await confirm.getByRole('button', { name: /^(да|удалить|ок|ok)$/i }).click();
    await expect(ui.address).toHaveCount(0);
    expect(await extensionDigits(ui.digits) === digits).toBe(true);
    const text = 'TEST_Проверка_' + crypto.randomUUID();
    await sendGroupText(page, text);
    await test.step('1. В отдельном профиле П3 открыть ранее скопированный адрес.', async () => {
      await guest.goto(url);
      // Ожидание 1: После шага 1 по старому адресу П3 не может вступить в эту группу или прочитать её переписку.
      await expect(guest.getByText('Ссылка не найдена', { exact: true })).toBeVisible();
      await expect(guest.getByRole('button', { name: /^вступить$/i })).toBeHidden();
      await expect(guest.getByTestId('message-text').getByText(text, { exact: true })).toBeHidden();
    });
  });
});
