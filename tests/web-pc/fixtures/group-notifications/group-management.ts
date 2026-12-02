import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { withPair } from '../calls-and-stickers/call';
import { infoPanel, openGroup, ownedGroup } from '../conferences/group';
import { withTestCleanup } from '../chat';

export async function withTestGroup(browser: Browser, page: Page, testInfo: TestInfo,
  body: (peer: Page, name: string) => Promise<void>) {
  await withPair(browser, page, async peer => {
    const group = ownedGroup(page, {});
    await withTestCleanup({ page, testInfo, cleanup: () => group.remove() }, async () => {
      await group.create();
      await group.confirmMembers(peer);
      await body(peer, group.name);
    });
  });
}

export async function groupSettings(page: Page, name: string) {
  await openGroup(page, name);
  const info = await infoPanel(page, name);
  await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
  await info.getByTestId('action-button-open-room-settings').click();
  // Техдолг: .popup--group-settings; проверен: уникален и работает; форма PopupRoomSettingsGroup.
  const form = page.locator('.popup--group-settings').filter({ visible: true });
  const field = form.getByTestId('create-group-name-input');
  await expect(field).toHaveValue(name);
  // Техдолг: .js-group-desc; проверен: уникален и работает; поле описания RoomSettingsMainForm.
  const description = form.locator('.js-group-desc');
  return { form, field, description, save: form.getByRole('button', { name: /^сохранить$/i }),
    cancel: form.getByRole('button', { name: /^отменить$/i }) };
}

export async function groupPermissions(page: Page, name: string) {
  const { form, save } = await groupSettings(page, name);
  await form.getByText('Разрешения', { exact: true }).click();
  const label = 'Просмотр информации о совещании';
  const option = form.getByLabel(label, { exact: true });
  await expect(option).toBeEnabled();
  return { form, save, option, label: form.getByText(label, { exact: true }) };
}

export async function groupNotifications(page: Page, name: string) {
  const info = await infoPanel(page, name);
  const block = info.getByTestId('chat-info-panel-toggle-notifications');
  await expect(block.getByText('Получать уведомления', { exact: true })).toBeVisible();
  return { control: block.getByRole('checkbox', { includeHidden: true }), toggle: block.getByTestId('switch') };
}

export function messageSearch(page: Page) {
  // Техдолг: #search-dialog-message-button; проверен: уникален и работает; поиск по сообщениям в шапке.
  const open = page.locator('#search-dialog-message-button').getByTestId('button-wrapper');
  const input = page.getByTestId('chat-message-search-input');
  // Техдолг: #searched-dialog-message; проверен: уникален и работает; результаты MessageSearchResults.
  const panel = page.locator('#searched-dialog-message');
  const rows = panel.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) });
  return { open, input, rows, async search(text: string) { await input.fill(text); await input.press('Enter'); } };
}

export async function sendGroupText(page: Page, text: string) {
  const input = page.getByTestId('chat-keyboard-input');
  await input.fill(text);
  await input.press('Enter');
  await expect(page.getByTestId('messages-list').getByTestId('message-text').getByText(text, { exact: true })).toBeVisible();
}

export function groupResult(page: Page, name: string) {
  const list = page.getByTestId('search-result-groups').getByTestId('search-result-list');
  return list.getByRole('listitem').filter({ has: page.getByTestId('contact-header-name-search-item').getByText(name, { exact: true }) });
}
