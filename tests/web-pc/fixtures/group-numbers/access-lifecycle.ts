import { expect, type Locator, type Page } from '@playwright/test';
import { groupSettings } from '../group-notifications/group-management';
import { setOption } from '../conferences/group';
import { accessPanel, fullAddress, invitationDetails } from '../group-invitations/invited-group';

export async function removeGroupExtension(info: Locator) {
  const ui = accessPanel(info);
  await expect(ui.digits).toBeVisible();
  await ui.number.click();
  await ui.action('REMOVE_EXT_NUMBER').click();
  await expect(ui.number).toHaveCount(0);
}

export async function revokeGroupLink(info: Locator) {
  const ui = accessPanel(info);
  const old = await fullAddress(ui.url);
  await ui.address.click();
  await ui.action('delete-link').click();
  // Новая группа создана без заявок, поэтому RoomLinkContextMenu удаляет ссылку непосредственно.
  await expect(ui.address).toHaveCount(0);
  return old;
}

export async function replaceGroupLink(page: Page, name: string, info: Locator) {
  const old = await revokeGroupLink(info);
  await page.goto('/chats');
  const s = await groupSettings(page, name);
  await s.form.getByText('Доступ по ссылке', { exact: true }).click();
  await setOption(s.form, 'Внешняя ссылка', true);
  await s.save.click();
  const invite = invitationDetails(page);
  await expect(invite.modal).toBeVisible();
  const current = await fullAddress(invite.link);
  expect(current !== old).toBe(true);
  await invite.close();
  return { old, current };
}

export async function extensionCounter(form: Locator) {
  const row = form.getByRole('listitem').filter({ has: form.page().getByText('Добавочный номер', { exact: true }) });
  await expect(row).toBeVisible();
  // Техдолг: .group-edit-list__count; проверен: уникален и работает; счётчик подписанной строки GroupMainSettings.
  return row.locator('.group-edit-list__count');
}
