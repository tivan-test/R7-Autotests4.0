import { expect, type Page, type Browser, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { participantName, withPair } from '../calls-and-stickers/call';
import { groupTile, infoPanel, openGroup, setOption, thirdName } from '../conferences/group';
import { choosePerson } from '../group-search/revisions/9c8d8b539f18f332/members';
import { invitationDetails, fullAddress, accessPanel } from '../group-invitations/invited-group';

export async function requests(owner: Page, group: string, { expectedCount }: { expectedCount?: number } = {}) {
  await owner.goto('/chats');
  await openGroup(owner, group);
  const info = await infoPanel(owner, group);
  const button = info.getByTestId('chat-info-panel-room-management').getByTestId('action-button-open-requests');
  if (expectedCount !== undefined) {
    await expect(button.getByText(String(expectedCount), { exact: true })).toBeVisible();
  }
  await button.click();
  const details = owner.getByTestId('info-panel-details');
  await expect(details.getByTestId('info-panel-details-title')).toContainText('Заявки');
  const rows = details.getByTestId('access-request-item');
  return { rows, third: rows.filter({ has: owner.getByTestId('access-request-name').getByText(thirdName(), { exact: true }) }) };
}

export async function wizardInvitation(browser: Browser, page: Page, testInfo: TestInfo, extension: boolean,
  body: (f: { name: string; invite: ReturnType<typeof invitationDetails>; create(): Promise<void> }) => Promise<void>) {
  await withPair(browser, page, async peer => {
    const name = 'TEST_W17_' + crypto.randomUUID();
    const wizard = channelWizard(page);
    const invite = invitationDetails(page);
    let submitted = false;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (!submitted) { await wizard.closeDraft(); return; }
      const recovery = await page.context().newPage();
      try {
        await recovery.goto('/chats');
        await openGroup(recovery, name);
        const info = await infoPanel(recovery, name);
        await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
        await info.getByTestId('action-button-delete-room').click();
        const modal = recovery.getByTestId('modal').filter({ hasText: 'Вы действительно хотите удалить группу?' });
        await modal.getByRole('button', { name: /^да$/i }).click();
        await expect(groupTile(recovery, name)).toHaveCount(0);
      } finally { await recovery.close(); }
    } }, async () => {
      await wizard.openGroup();
      await expect(groupTile(page, name)).toHaveCount(0);
      await wizard.name.fill(name);
      await wizard.next.click();
      await setOption(wizard.form, 'Внешняя ссылка', true);
      await setOption(wizard.form, 'Добавочный номер', extension);
      if (extension) {
        // Техдолг: #group-link-attributes-timeout-select; проверен: уникален и работает; RG-0019, нужен testid срока.
        const duration = wizard.form.locator('#group-link-attributes-timeout-select');
        // Техдолг: a.js-select-value; проверен: уникален и работает; RG-0019, нужен testid выбранного срока.
        const selected = duration.locator('a.js-select-value');
        // Техдолг: .select__text; проверен: уникален и работает; точная подпись выбранного срока без соседней стрелки.
        const shown=selected.locator('.select__text');
        if (!/^без срока$/i.test((await shown.innerText()).trim())) {
          await selected.click();
          // Техдолг: .settings-list__select; проверен: уникален и работает; отдельное меню длительности LinkDurationElements.
          const menu=page.locator('.settings-list__select').filter({visible:true});
          await menu.getByText(/^без срока$/i).click();
        }
        await expect(shown).toBeVisible(); await expect(shown).toHaveText(/^без срока$/i);
      }
      await wizard.next.click();
      await wizard.next.click();
      await expect(wizard.title).toHaveText('Добавление участников');
      const chips = wizard.form.getByTestId('chip-item');
      await expect(chips).toHaveCount(0);
      await choosePerson(wizard.form, participantName(2));
      await expect(chips).toHaveCount(1);
      await expect(chips.getByText(participantName(2), { exact: true })).toBeVisible();
      await body({ name, invite, async create() {
        submitted = true;
        await wizard.form.getByRole('button', { name: /^создать$/i }).click();
        await expect(invite.modal).toBeVisible();
      } });
      const received = await fullAddress(invite.link);
      await invite.close();
      await openGroup(page, name);
      const ui = accessPanel(await infoPanel(page, name));
      await expect.poll(async () => (await fullAddress(ui.url)) === received).toBe(true);
      await peer.goto(received);
      await expect(groupTile(peer, name)).toHaveAttribute('data-state', 'active');
    });
  });
}
