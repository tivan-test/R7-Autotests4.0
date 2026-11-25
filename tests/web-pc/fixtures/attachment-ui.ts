import { expect, type Locator, type Page } from '@playwright/test';
import { assertSameChat, attachmentLabels, dismissMenus, type PeerChat } from './chat';

const visibleMenus = (page: Page) => page.getByTestId('context-menu').filter({ visible: true });

export function menuOptionIn(menu: Locator, name: string) {
  return menu.getByTestId('context-menu-item').getByText(name, { exact: true }).filter({ visible: true });
}

export async function assertClosedMenus(chat: PeerChat) {
  await expect(visibleMenus(chat.page)).toHaveCount(0);
}

export async function dismissAttachmentMenus(chat: PeerChat) {
  await dismissMenus(chat);
  await assertClosedMenus(chat);
}

export async function dismissOpenMenus(chat: PeerChat) {
  if (await visibleMenus(chat.page).count()) await dismissAttachmentMenus(chat);
}

export async function openAttachmentMenu(chat: PeerChat) {
  await chat.attachment.click();
  const menus = visibleMenus(chat.page);
  await expect(menus).toHaveCount(1);
  return menus.filter({ has: chat.page.getByText(attachmentLabels[0], { exact: true }) });
}

export async function hoverFileMenu(chat: PeerChat, root: Locator) {
  const parent = root.getByTestId('context-menu-item').filter({
    has: chat.page.getByText(attachmentLabels[0], { exact: true }),
  });
  const submenu = visibleMenus(chat.page).filter({
    hasNot: chat.page.getByText(attachmentLabels[0], { exact: true }),
  });
  await expect(submenu).toHaveCount(0);
  await parent.hover();
  await expect(parent).toBeVisible();
  await expect(visibleMenus(chat.page)).toHaveCount(2);
  await expect(submenu).toHaveCount(1);
  return { parent, submenu };
}

export async function openFileMenu(chat: PeerChat) {
  const root = await openAttachmentMenu(chat);
  const { submenu } = await hoverFileMenu(chat, root);
  return submenu;
}

export function fileDialog(page: Page) {
  // Техдолг: .popup--confirmation; проверен: уникален и работает; нужен testid окна создания файла.
  return page.locator('.popup--confirmation').filter({ visible: true });
}

export async function dismissFileDialog(chat: PeerChat, dialog: Locator) {
  if (await dialog.isVisible()) {
    // Техдолг: .js-cancel-btn; проверен: уникален и работает; нужен testid отмены создания файла.
    await dialog.locator('.js-cancel-btn').click();
    await expect(dialog).toBeHidden();
    await assertSameChat(chat);
  }
  await dismissOpenMenus(chat);
}
