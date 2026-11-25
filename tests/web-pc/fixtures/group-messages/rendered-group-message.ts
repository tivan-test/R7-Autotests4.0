import { visiblePayload } from '../channels/visible-message-payload';
import { expect, type Page } from '@playwright/test';

export function groupMessage(page: Page, text: string) {
  const main = page.getByTestId('chat-main');
  const editor = main.getByTestId('chat-keyboard-input');
  const row = main.getByTestId('messages-list').getByTestId('message-bubble-wrapper').filter({
    has: page.getByTestId('message-text').filter({hasText:text}),
  });
  const content = row.getByTestId('message-text');
  const menu = page.getByTestId('context-menu').filter({ visible: true });
  return { row, content, editor, menu, async assertText() { await expect.poll(() => visiblePayload(content,text)).toBe(true); }, option: (name: string) => menu.getByText(name, { exact: true }),
    async openMenu() {
      await content.click({ button: 'right' });
      await expect(menu).toBeVisible();
    } };
}
