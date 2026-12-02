import { expect, type Page } from '@playwright/test';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { participantName } from '../calls-and-stickers/call';
import { groupTile, openGroup, infoPanel, setOption } from '../conferences/group';

export function closedChannel(page: Page) {
  const name = 'TEST_W09_' + crypto.randomUUID();
  let attempted = false;
  return { name, async create() {
    const wizard = channelWizard(page);
    await wizard.openGroup();
    await expect(groupTile(page, name)).toHaveCount(0);
    await wizard.switchToChannel();
    await wizard.name.fill(name);
    await wizard.next.click();
    await setOption(wizard.form, 'Внешняя ссылка', false);
    await wizard.next.click();
    await expect(wizard.form.getByText('Разрешения', { exact: true })).toBeVisible();
    await wizard.next.click();
    await wizard.form.getByTestId('add-participants-search-input').fill(participantName(2));
    const row = wizard.form.getByTestId('contact-list-item').filter({ has: page.getByTestId('participant-title').getByText(participantName(2), { exact: true }) });
    await row.click();
    await expect(row).toHaveAttribute('data-state', 'checked');
    await expect(wizard.form.getByTestId('chip-item')).toHaveCount(1);
    attempted = true;
    await wizard.form.getByRole('button', { name: /^создать$/i }).click();
    await expect(wizard.form).toBeHidden();
    await openGroup(page, name);
  }, async remove() {
    if (!attempted) return;
    const cleanup = await page.context().newPage();
    cleanup.setDefaultTimeout(8_000);
    try {
      await cleanup.goto('/chats');
      await openGroup(cleanup, name);
      const panel = await infoPanel(cleanup, name);
      await expect(panel.getByText('Вы создатель этого канала', { exact: true })).toBeVisible();
      const remove = panel.getByTestId('action-button-delete-room');
      await expect(remove).toContainText('Удалить канал');
      await remove.click();
      const confirm = cleanup.getByTestId('modal').filter({ visible: true });
      await expect(confirm).toContainText(/удалить канал/i);
      await confirm.getByRole('button', { name: /^да$/i }).click();
      await expect(groupTile(cleanup, name)).toHaveCount(0);
    } finally { await cleanup.close(); }
  } };
}
