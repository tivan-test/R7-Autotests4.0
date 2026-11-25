import { expect, type Page } from '@playwright/test';
import { participantName } from '../../../calls-and-stickers/call';
import { reactions } from '../../../group-numbers/rendered-message-reactions';

export function details(page: Page) {
  const modal = page.getByTestId('modal-overlay').filter({ has: page.getByTestId('modal-header').getByText('Подробности прочтения', { exact: true }) });
  const count = modal.getByTestId('message-details-modal-all-reactions-counter');
  const all = modal.getByTestId('tabs-tab').filter({ has: page.getByTestId('message-details-modal-all-reactions-counter') });
  const tab = (emoji: string) => modal.getByTestId('tabs-tab').filter({ has: page.getByText(emoji, { exact: true }) });
  const names = modal.getByTestId('list-item').filter({ visible: true }).getByTestId('list-item-title').filter({ visible: true });
  return { modal, count, all, tab, names, async exact(actors: number[]) {
    await expect(names).toHaveCount(actors.length);
    await expect.poll(() => names.allInnerTexts().then(values => values.map(v => v.trim()).sort())).toEqual(actors.map(n => participantName(n as 1|2)).sort());
  }, async openAll() { await all.click(); await expect(all).toHaveAttribute('data-state', 'active'); } };
}

export async function prepareDetails(mine: ReturnType<typeof reactions>, theirs: ReturnType<typeof reactions>) {
  await mine.select('👍');
  await theirs.select('🔥');
  await mine.count('👍', 1);
  await mine.count('🔥', 1);
  await mine.open();
}
export async function openDetails(mine: ReturnType<typeof reactions>) {
  await mine.menu.getByText('Подробности прочтения', { exact: true }).click();
  const view = details(mine.msg.page());
  await expect(view.modal).toBeVisible();
  return view;
}
