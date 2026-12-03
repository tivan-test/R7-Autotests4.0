import { expect, type Page } from '@playwright/test';

export async function expectNeutralChat(page: Page, standOrigin: string) {
  // withThree opens /chats before the link. Recognize that screen positively;
  // a missing target title alone also matches an open chat that is still loading.
  // URL matchers print the entire address on failure, including a private invite.
  await expect.poll(() => {
    const url = new URL(page.url());
    return url.origin === standOrigin && url.pathname === '/chats';
  }, { message: 'П3 находится на исходной странице чатов стенда' }).toBe(true);
  const main = page.getByTestId('chat-main');
  await expect(main).toBeVisible();
  await expect(main.getByText('Выберите чат для начала общения!', { exact: true })).toBeVisible();
  await expect(main.getByTestId('messages-list')).toBeHidden();
  await expect(main.getByTestId('chat-keyboard-input')).toBeHidden();
}

export async function expectPrivateHistoryHidden(guest: Page, controlText: string) {
  // A leaked history need not include the group name or a chat header.
  await expect(guest.getByText(controlText)).toBeHidden();
}
