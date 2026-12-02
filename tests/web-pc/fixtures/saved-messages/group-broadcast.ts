import { expect, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { groupTile, infoPanel, openGroup, setOption } from '../conferences/group';

export async function withBroadcastList(page: Page, testInfo: TestInfo, body: (f: { list: ReturnType<Page['getByTestId']>;
  add: ReturnType<Page['getByTestId']>; form: ReturnType<Page['getByTestId']> }) => Promise<void>) {
  const name = 'TEST_Трансляция_' + crypto.randomUUID();
  const wizard = channelWizard(page);
  let submitted = false;
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (!submitted) { await wizard.closeDraft(); return; }
    await page.goto('/chats');
    await openGroup(page, name);
    const info = await infoPanel(page, name);
    await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
    await info.getByTestId('action-button-delete-room').click();
    await page.getByTestId('modal').filter({ hasText: 'Вы действительно хотите удалить группу?' }).getByRole('button', { name: /^да$/i }).click();
    await expect(groupTile(page, name)).toHaveCount(0);
  } }, async () => {
    await wizard.openGroup();
    await expect(groupTile(page, name)).toHaveCount(0);
    await wizard.name.fill(name);
    await wizard.next.click();
    await setOption(wizard.form, 'Внешняя ссылка', false);
    await setOption(wizard.form, 'Добавочный номер', false);
    await wizard.next.click();
    await wizard.next.click();
    await expect(wizard.title).toHaveText('Добавление участников');
    await expect(wizard.form.getByTestId('chip-item')).toHaveCount(0);
    const create = wizard.form.getByRole('button', { name: /^создать$/i });
    await expect(create).toBeEnabled();
    submitted = true;
    await create.click();
    await expect(wizard.form).toBeHidden();
    await openGroup(page, name);
    const info = await infoPanel(page, name);
    await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
    await info.getByTestId('action-button-open-room-settings').click();
    await wizard.form.getByText('Трансляции', { exact: true }).click();
    const list = page.getByTestId('modal').filter({ has: page.getByTestId('modal-header').getByText('Трансляции', { exact: true }) });
    await expect(list).toBeVisible();
    await expect.poll(() => list.evaluate(el => el.querySelectorAll('[data-streaming-id]').length)).toBe(0);
    const form = page.getByTestId('modal').filter({ has: page.getByTestId('streams_name_input-input') });
    await body({ list, add: list.getByTestId('add-streams-config'), form });
  });
}
