import { expect, type Page } from '@playwright/test';

export { withTestCleanup } from '../../../automation/runner/test-cleanup';

export async function openFavorites(page: Page) {
  await page.goto('/chats');
  await page.getByTestId('header-profile-avatar').click();
  // Техдолг: .user-profile; проверен: уникален и работает; нужен testid панели профиля.
  const profile = page.locator('.user-profile');
  await profile.getByText('Перейти в избранное', { exact: true }).click();
  const chat = page.getByTestId('chat-main');
  await expect(chat).toBeVisible();
  await expect(chat.getByTestId('chat-info-panel-favorites-info')
    .getByText('Избранное', { exact: true })).toBeVisible();
  await expect(chat.getByTestId('messages-list')).toBeVisible();
}

function noteInHistory(page: Page, text: string) {
  const literal = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return page.getByTestId('chat-main').getByTestId('messages-list')
    .getByTestId('message-bubble').getByTestId('message-text')
    .filter({ hasText: new RegExp(literal) });
}

export async function visibleOwnNote(page: Page, text: string) {
  const note = noteInHistory(page, text);
  await expect(note).toHaveCount(1);
  await expect(note).toBeVisible();
  return note;
}

export async function enterNote(page: Page, text: string) {
  await expect(noteInHistory(page, text)).toHaveCount(0);
  const editor = page.getByTestId('chat-keyboard-input');
  await editor.click();
  await expect(editor).toHaveAttribute('contenteditable', 'true');
  await expect(editor).not.toHaveClass(/disabled/);
  await editor.fill(text);
}

export async function removeOwnNote(page: Page, text: string) {
  // Поиск может оставаться открытым, поэтому снова выбираем нужный чат.
  await openFavorites(page);
  const note = await visibleOwnNote(page, text);
  await expect(note).toContainText(text, { useInnerText: true });
  await note.click({ button: 'right' });
  await page.getByText('Удалить', { exact: true }).click();
  const confirmation = page.getByTestId('modal');
  await expect(confirmation).toContainText('Вы уверены, что хотите удалить это сообщение?');
  await confirmation.getByRole('button', { name: /^Да$/i }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByTestId('chat-main').getByTestId('messages-list')).toBeVisible();
  await expect(note).toHaveCount(0);
}

export async function applicationItem(page: Page, name: string) {
  await page.goto('/chats');
  // Техдолг: .js-disk-menu; проверен: уникален и работает; нужен testid кнопки приложений.
  const open = page.locator('.js-disk-menu');
  await open.click();
  // Техдолг: .context-menu__box; проверен: уникален и работает; нужен testid меню приложений.
  const menu = page.locator('.context-menu__box').filter({ visible: true });
  const item = menu.getByText(name, { exact: true });
  await expect(item).toBeVisible();
  return item;
}
