import { expect, type Page } from '@playwright/test';
import { groupTile } from '../conferences/group';
import { peerView } from '../chat-map/new-private-message';

export function listTile(page: Page, name: string) {
  const tile = groupTile(page,name);
  const details = tile.getByTestId('chat-details');
  const unread = details.getByTestId('unread-notification').and(page.locator('[data-state="visible"]'));
  const pin = details.getByTestId('pin-icon').and(page.locator('[data-state="visible"]'));
  const menu = page.getByTestId('context-menu').filter({ visible: true });
  async function showMenu() {
    await expect(tile).toHaveCount(1);
    await tile.click({ button: 'right' });
    await expect(menu).toBeVisible();
  }
  return { tile, unread, pin, menu, showMenu, item: (label: string) => menu.getByText(label, { exact: true }),
    async pinGroup() {
      await menu.getByText('Закрепить', { exact: true }).click();
      const occupied = page.getByText('Закрепить можно не больше 4 чатов', { exact: true });
      await expect(pin.or(occupied)).toBeVisible();
      if (await occupied.isVisible()) throw Error('У П1 заняты все четыре места закрепления; требуется выделенное свободное место.');
      await expect(pin).toBeVisible();
    } };
}

export async function sendWhileAway(owner: Page, peer: Page) {
  await peerView(peer);
  await peer.goto('/contacts');
  await expect(peer.getByTestId('users-search-input')).toBeVisible();
  const input = owner.getByTestId('chat-main').getByTestId('chat-keyboard-input');
  await expect(input).toHaveText('');
  const message = 'TEST_Непрочитанное_' + crypto.randomUUID();
  await input.fill(message);
  await input.press('Enter');
  await expect(owner.getByTestId('messages-list').getByTestId('message-text').filter({ hasText: message })).toBeVisible();
}
