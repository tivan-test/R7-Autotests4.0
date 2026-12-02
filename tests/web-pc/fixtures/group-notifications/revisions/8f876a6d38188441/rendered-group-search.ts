import { expect, type Page } from '@playwright/test';

export function chatMessage(page: Page, text: string) {
  return page.getByTestId('messages-list').getByTestId('message-text').filter({ hasText: text });
}
export async function sendGroupText(page: Page, text: string) {
  const input = page.getByTestId('chat-main').getByTestId('chat-keyboard-input');
  await expect(input).toHaveAttribute('contenteditable','true');
  await expect(input).toBeEditable();
  await input.fill(text);
  await input.press('Enter');
  await expect(chatMessage(page,text)).toBeVisible();
}
export function groupResult(page: Page, name: string) {
  return page.getByTestId('search-result-groups').getByTestId('name-search-item').filter({ hasText: name });
}
