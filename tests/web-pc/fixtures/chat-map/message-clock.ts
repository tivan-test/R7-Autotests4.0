import { expect, type Locator } from '@playwright/test';

export async function messageClock(row:Locator) {
  const time=row.getByTestId('message-status-send-time').filter({visible:true});
  async function rendered() {
    return [...new Set((await time.allInnerTexts()).map(x=>x.trim()).filter(Boolean))];
  }
  await expect.poll(rendered).toEqual([expect.stringMatching(/^\d{1,2}:\d{2}$/)]);
  return (await rendered())[0];
}
