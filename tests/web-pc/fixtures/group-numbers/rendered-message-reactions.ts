import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { withTestGroup } from '../group-notifications/group-management';
import { sendGroupText } from '../group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { blankHistory } from '../personal-messages/private-text';

export function reactions(page: Page, text: string) {
  const msg = page.getByTestId('message-bubble-wrapper').filter({ has: page.getByTestId('message-text').filter({hasText:text}) });
  // Техдолг: #context-menu-wrapper; проверен: уникален и работает; портал ContextMenuInner.
  const overlay = page.locator('#context-menu-wrapper');
  const menu = overlay.getByTestId('context-menu').filter({ visible: true });
  // Техдолг: ul.reactions__qOU86; проверен: уникален и работает; список ReactionsPanel.
  const palette = overlay.locator('ul.reactions__qOU86');
  // Техдолг: .ui-kit-icon__see-more-icon--double-color; проверен: уникален и работает; иконка разворачивания ReactionPalette.
  const expand = palette.getByRole('button').filter({ has: page.locator('.ui-kit-icon__see-more-icon--double-color') });
  const choice = (emoji: string) => palette.getByRole('button').filter({ has: page.getByText(emoji, { exact: true }) });
  const item = (emoji: string) => msg.getByRole('button').filter({ has: page.getByText(emoji, { exact: true }) });
  return { msg, item, menu, palette, choice, async open(expanded = false) {
    await msg.getByTestId('message-bubble').click({ button: 'right' });
    await expect(menu).toBeVisible();
    if (expanded) { await expand.click(); await expect(expand).toBeHidden(); }
  }, async close() {
    await blankHistory(page.getByTestId('messages-list'));
    await expect(menu).toBeHidden();
    await expect(palette).toBeHidden();
    await expect(msg).toBeVisible();
  }, async select(emoji: string) {
    await this.open();
    if (!(await choice(emoji).isVisible())) await expand.click();
    await choice(emoji).click();
    await expect(menu).toBeHidden();
  }, async count(emoji: string, value: number) {
    await expect(item(emoji).getByText(String(value), { exact: true })).toBeVisible();
  } };
}

export async function withReactionMessage(browser: Browser, page: Page, testInfo: TestInfo,
  body: (owner: ReturnType<typeof reactions>, other: ReturnType<typeof reactions>, name: string) => Promise<void>) {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const text = 'TEST_Реакции_' + crypto.randomUUID();
    await sendGroupText(page, text);
    const owner = reactions(page, text);
    const other = reactions(peer, text);
    await expect(other.msg).toBeVisible();
    await body(owner, other, name);
  });
}
