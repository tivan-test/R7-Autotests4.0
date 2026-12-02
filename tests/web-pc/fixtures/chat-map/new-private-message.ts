import { expect, type Locator, type Page } from '@playwright/test';
import { participantName } from '../calls-and-stickers/call';
import { type PeerChat } from '../chat';
import { readHistory } from '../chat-dialogs/empty-draft';

export async function peerView(page: Page) {
  await page.goto('/chats');
  const tile = page.getByTestId('chats-list').getByTestId('chat-item').filter({
    has: page.getByTestId('chat-name').getByText(participantName(1), { exact: true }),
  });
  await expect(tile.getByTestId('chat-details')).toHaveClass(/\bcontact-private\b/);
  await tile.click();
  await expect(tile).toHaveAttribute('data-state', 'active');
  return page.getByTestId('chat-main').getByTestId('messages-list');
}

export async function ownMessage(chat: PeerChat, content: Locator) {
  const previous = await readHistory(chat);
  const candidates = chat.history.getByTestId('message-bubble-wrapper').filter({ has: content });
  let id: string | undefined;
  const fresh = () => candidates.evaluateAll((rows, old) =>
    rows.filter(el => /\boutgoing__/.test(el.className) && !!el.id && !old.includes(el.id)).map(el => el.id), previous);
  function byId(history: Locator, value: string) {
    if (!/^[\w-]+$/.test(value)) throw Error('Не удалось безопасно идентифицировать сообщение.');
    const escaped = value.replace(/^([0-9])/, (_, digit: string) => '\\3' + digit + ' ');
    // Техдолг: #VALUE; проверен: уникален и работает; MessageTemplateWrapper устанавливает id новой отправленной записи.
    return history.getByTestId('message-bubble-wrapper').and(history.page().locator(`#${escaped}`));
  }
  return { async identify() {
    await expect.poll(fresh).toHaveLength(1);
    [id] = await fresh();
    const row = byId(chat.history, id);
    await expect(row).toBeVisible();
    return row;
  }, incoming(history: Locator) {
    if (!id) throw Error('Исходящая запись ещё не идентифицирована.');
    return byId(history, id);
  }, async cleanup() {
    if (!id) {
      const matches = await fresh();
      if (!matches.length) return;
      if (matches.length !== 1) throw Error('Несколько новых записей, автоматическое удаление неоднозначно.');
      [id] = matches;
    }
    const row = byId(chat.history, id);
    await expect(row).toHaveClass(/\boutgoing__/);
    await expect(row.filter({ has: content })).toHaveCount(1);
    await row.click({ button: 'right' });
    const menu = chat.page.getByTestId('context-menu').filter({ visible: true });
    await menu.getByText('Удалить', { exact: true }).click();
    const modal = chat.page.getByTestId('modal').filter({ hasText: /удалить это сообщение/i });
    const both = modal.getByText('Удалить для всех', { exact: true });
    if (await both.isVisible() && !(await modal.getByRole('checkbox', { includeHidden: true }).isChecked())) await both.click();
    await modal.getByRole('button', { name: /^да$/i }).click();
    await expect(row).toHaveCount(0);
  } };
}
