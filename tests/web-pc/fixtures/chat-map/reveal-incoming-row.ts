import { errors, expect, type Locator } from '@playwright/test';

export async function revealIncomingRow(history: Locator, row: Locator) {
  await expect(history).toBeVisible();
  const down = history.page().getByTestId('chat-main').getByTestId('chat-scroll-down-button').filter({ visible: true });
  // The first down action may reveal the last-read anchor; the second reaches the latest message.
  for (let navigation = 0; navigation < 2; navigation++) {
    await expect.poll(async () => await row.isVisible() || await down.isVisible()).toBe(true);
    if (await row.isVisible()) break;
    try { await down.click({ timeout: 1000 }); }
    catch (error) { if (!(error instanceof errors.TimeoutError)) throw error; }
    try { await expect(row).toBeVisible({ timeout: 2000 }); break; }
    catch (error) { if (navigation === 1) throw error; }
  }
  await expect(row).toBeVisible();
  await row.scrollIntoViewIfNeeded();
  return row;
}
