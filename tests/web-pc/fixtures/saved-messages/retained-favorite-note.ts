import { expect, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { groupMessage } from '../group-messages/group-message';

export async function openFavorites(page: Page) {
  await page.goto('/chats');
  await page.getByTestId('header-profile-avatar').click();
  // Техдолг: .user-profile; проверен: уникален и работает; пункт открытия Избранного в меню профиля.
  await page.locator('.user-profile').getByText('Перейти в избранное', { exact: true }).click();
  const main = page.getByTestId('chat-main');
  await expect(main.getByTestId('chat-keyboard-input')).toBeVisible();
  const favorite = page.getByTestId('chats-list').getByTestId('chat-item').filter({ has: page.getByTestId('chat-name').getByText('Избранное', { exact: true }) });
  await expect(favorite).toHaveAttribute('data-state', 'active');
  return main;
}

export async function favoriteInformation(page: Page) {
  const panel = page.getByTestId('chat-info-panel');
  if (!(await panel.isVisible())) {
    // Техдолг: .js-info-panel-switch; проверен: уникален и работает; переключатель информации в шапке Избранного.
    await page.getByTestId('chat-main').locator('.js-info-panel-switch').click();
  }
  await expect(panel.getByTestId('chat-info-panel-favorites-info')).toContainText('Избранное');
  return panel;
}

export function noteDeleteModal(page: Page) {
  return page.getByTestId('modal').filter({ hasText: 'Вы уверены, что хотите удалить это сообщение?' });
}

export async function withFavoriteNote(page: Page, testInfo: TestInfo, body: (f: { text: string;
  note: ReturnType<typeof groupMessage>; remove: ReturnType<typeof noteDeleteModal> }) => Promise<void>) {
  await openFavorites(page);
  const text = 'TEST_Удаление_' + crypto.randomUUID();
  const note = groupMessage(page, text);
  await expect(note.row).toHaveCount(0);
  const remove = noteDeleteModal(page);
  let created = false;
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    // Navigation discards any outstanding confirmation, including clear-all. Only the newly identified note may be removed.
    await openFavorites(page);
    await expect(page.getByTestId('messages-list')).toBeVisible();
    if (created) await expect(note.content).toBeVisible();
    else if (!(await note.row.count())) return;
    await expect(note.content).toHaveText(text);
    await note.openMenu();
    await note.option('Удалить').click();
    await remove.getByRole('button', { name: /^да$/i }).click();
    await expect(note.row).toHaveCount(0);
  } }, async () => {
    await note.editor.fill(text);
    await note.editor.press('Enter');
    await expect(note.content).toBeVisible();
    created = true;
    await body({ text, note, remove });
  });
}

export function clearWarning(page: Page) {
  return page.getByTestId('modal').filter({ hasText: 'Вы действительно хотите удалить все данные из личного архива?' });
}
