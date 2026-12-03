import { expect, type Page, type Browser, type TestInfo, type Locator } from '@playwright/test';
import { withTestCleanup } from '../../../chat';
import { channelWizard } from '../../../chat-dialogs/channel-wizard';
import { participantName } from '../../../calls-and-stickers/call';
import { groupTile, infoPanel, openGroup, ownedGroup, setOption, thirdName, type GroupOptions } from '../../../conferences/group';
import { messageSearch } from '../../../group-notifications/group-management';
import { sendGroupText } from '../../../group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { withThree } from '../../../group-permissions/group-access';

export async function foundGroupMessage(page: Page, name: string) {
  await openGroup(page, name);
  const marker = `TEST_Метка_${crypto.randomUUID()}`;
  await sendGroupText(page, marker);
  const search = messageSearch(page);
  await search.open.click();
  await search.search(marker);
  const result = search.rows.getByText(marker, { exact: true });
  await expect(result).toBeVisible();
  return { ...search, result };
}

export function members(page: Page) {
  const details = page.getByTestId('info-panel-details');
  const rows = details.getByTestId('participant');
  const names = rows.getByTestId('participant-title');
  return { details, rows, names, input: details.getByTestId('chat-sidebar-room-members-search-input'),
    async open(name: string) {
      await openGroup(page, name);
      const info = await infoPanel(page, name);
      await info.getByTestId('action-button-open-room-members').click();
      await expect(details.getByText('Участники группы', { exact: true })).toBeVisible();
    },
    async exact(expected: string[]) {
      await expect(rows).toHaveCount(expected.length);
      await expect.poll(() => names.allInnerTexts().then(list => list.map(s => s.replace(/\(я\)/ig, '').trim()).sort()))
        .toEqual([...expected].sort());
    },
  };
}

export async function leavePrompt(page: Page, name: string) {
  await openGroup(page, name);
  const panel = await infoPanel(page, name);
  await panel.getByTestId('action-button-leave-room').click();
  const modal = page.getByTestId('modal').filter({ visible: true });
  await expect(modal).toHaveCount(1);
  await expect(modal.getByText('Вы действительно хотите покинуть группу?', { exact: true })).toBeVisible();
  return modal;
}

export async function choosePerson(scope: Locator, name: string, select = true) {
  const list = scope.getByTestId('contact-list');
  await scope.getByTestId('add-participants-search-input').fill(name);
  const row = list.getByTestId('contact-list-item').filter({ has: scope.page().getByTestId('participant-title').getByText(name, { exact: true }) });
  await expect(row).toHaveCount(1);
  await expect(row).toBeVisible();
  if (select) {
    await row.click();
    await expect(row).toHaveAttribute('data-state', 'checked');
  }
  return row;
}

export async function addMembers(page: Page, name: string) {
  const list = members(page);
  await list.open(name);
  await list.details.getByTestId('add-button').click();
  const modal = page.getByTestId('add-participants-modal');
  await expect(modal).toBeVisible();
  return modal;
}

export async function threeInGroup(browser: Browser, page: Page, testInfo: TestInfo, inviteThird: boolean,
  body: (second: Page, third: Page, name: string) => Promise<void>,
  options: Pick<GroupOptions, 'requireExtensionNumberControl'> = {}) {
  await withThree(browser, page, async (second, third) => {
    expect(new Set([participantName(1), participantName(2), thirdName()]).size).toBe(3);
    const group = ownedGroup(page, { ...options, ...(inviteThird ? { hands: false } : {}) });
    await withTestCleanup({ page, testInfo, cleanup: () => group.remove() }, async () => {
      await group.create();
      await group.confirmMembers(second);
      await body(second, third, group.name);
    });
  });
}

export async function withStagedGroup(browser: Browser, page: Page, testInfo: TestInfo,
  body: (name: string, create: () => Promise<void>) => Promise<void>) {
  await withThree(browser, page, async () => {
    const groupName = `TEST_W15_${crypto.randomUUID()}`;
    const wizard = channelWizard(page);
    let submitted = false;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (!submitted) { await wizard.closeDraft(); return; }
      const recovery = await page.context().newPage();
      try {
        await recovery.goto('/chats');
        await openGroup(recovery, groupName);
        const info = await infoPanel(recovery, groupName);
        await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
        await info.getByTestId('action-button-delete-room').click();
        const modal = recovery.getByTestId('modal').filter({ visible: true });
        await expect(modal).toContainText('Вы действительно хотите удалить группу?');
        await modal.getByRole('button', { name: /^да$/i }).click();
        await expect(groupTile(recovery, groupName)).toHaveCount(0);
      } finally { await recovery.close(); }
    } }, async () => {
      await wizard.openGroup();
      await expect(groupTile(page, groupName)).toHaveCount(0);
      await expect(wizard.form.getByLabel('Информационный канал', { exact: true })).not.toBeChecked();
      await wizard.name.fill(groupName);
      await wizard.next.click();
      await setOption(wizard.form, 'Внешняя ссылка', false);
      await setOption(wizard.form, 'Добавочный номер', false);
      await wizard.next.click();
      await wizard.next.click();
      await expect(wizard.title).toHaveText('Добавление участников');
      await expect(wizard.form.getByTestId('chip-item')).toHaveCount(0);
      for (const guest of [participantName(2), thirdName()]) await choosePerson(wizard.form, guest);
      const chips = wizard.form.getByTestId('chip-item');
      await expect(chips).toHaveCount(2);
      for (const guest of [participantName(2), thirdName()]) await expect(chips.getByText(guest, { exact: true })).toBeVisible();
      await body(groupName, async () => {
        submitted = true;
        await wizard.form.getByRole('button', { name: /^создать$/i }).click();
        await expect(wizard.form).toBeHidden();
      });
    });
  });
}
