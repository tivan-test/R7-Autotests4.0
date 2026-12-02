import { expect, type Page } from '@playwright/test';
export async function expectPrivateHistoryHidden(guest: Page, controlText: string) {
  // A leaked history need not include the group name or a chat header.
  await expect(guest.getByText(controlText)).toBeHidden();
}
