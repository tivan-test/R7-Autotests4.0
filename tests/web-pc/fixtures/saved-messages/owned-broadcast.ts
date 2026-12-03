import { expect, type Page, type TestInfo } from '@playwright/test';
import { trackBroadcast } from './owned-broadcast-receipt';
import { withTestCleanup } from '../chat';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { groupTile, infoPanel, openGroup } from '../conferences/group';

export async function withBroadcastList(page: Page, testInfo: TestInfo, body: (f: { name: string; list: ReturnType<Page['getByTestId']>;
  add: ReturnType<Page['getByTestId']>; form: ReturnType<Page['getByTestId']> }) => Promise<void>) {
  const name = 'TEST_Трансляция_' + crypto.randomUUID();
  const wizard = channelWizard(page);
  const tracked = trackBroadcast(page,testInfo,name);
  let submitted = false;
  try { await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (!submitted) { await wizard.closeDraft(); return; }
    await page.goto('/chats');
    await openGroup(page, name);
    const info = await infoPanel(page, name);
    await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
    await expect(info.getByText('Описание_'+name,{exact:true})).toBeVisible();
    await expect.poll(tracked.id).toBeTruthy();
    const id=tracked.id()!;
    await info.getByTestId('action-button-delete-room').click();
    const [deleted]=await Promise.all([
      page.waitForResponse(response=>response.request().method()==='DELETE' && new URL(response.url()).pathname.endsWith('/room/'+id)),
      page.getByTestId('modal').filter({ hasText:'Вы действительно хотите удалить группу?' }).getByRole('button',{name:/^да$/i}).click(),
    ]);
    expect(deleted.ok()).toBe(true);
    await expect(groupTile(page, name)).toHaveCount(0);
    tracked.removed();
  } }, async () => {
    await wizard.openGroup();
    await expect(groupTile(page, name)).toHaveCount(0);
    await wizard.name.fill(name);
    await wizard.form.getByPlaceholder('Описание группы (опционально)',{exact:true}).fill('Описание_'+name);
    await wizard.next.click();
    const external=wizard.form.getByLabel('Внешняя ссылка',{exact:true});
    if (await external.isChecked()) await wizard.form.getByText('Внешняя ссылка',{exact:true}).click();
    await expect(external).not.toBeChecked();
    await wizard.next.click();
    await wizard.next.click();
    await expect(wizard.title).toHaveText('Добавление участников');
    await expect(wizard.form.getByTestId('chip-item')).toHaveCount(0);
    const create = wizard.form.getByRole('button', { name: /^создать$/i });
    await expect(create).toBeEnabled();
    await create.click();
    // Техдолг: .popup--confirmation; проверен: уникален и работает; ModalConfirmOneMembers для группы без участников.
    const warning=page.locator('.popup--confirmation').filter({hasText:'Продолжить создание группы?',visible:true});
    await expect(warning.getByText('Вы единственный участник в группе',{exact:true})).toBeVisible();
    submitted = true;
    await warning.getByRole('button',{name:/^продолжить$/i}).click();
    await expect(wizard.form).toBeHidden();
    await expect.poll(tracked.id).toBeTruthy();
    await page.goto('/chats');
    await openGroup(page, name);
    const info=await infoPanel(page,name);
    await expect(info.getByText('Вы создатель этой группы',{exact:true})).toBeVisible();
    await info.getByTestId('action-button-open-room-settings').click();
    await expect(wizard.name).toHaveValue(name);
    await wizard.form.getByText('Трансляции', { exact: true }).click();
    const list = page.getByTestId('modal').filter({ has: page.getByTestId('modal-header').getByText('Трансляции', { exact: true }) });
    await expect(list).toBeVisible();
    await expect.poll(() => list.evaluate(el => el.querySelectorAll('[data-streaming-id]').length)).toBe(0);
    const form = page.getByTestId('modal').filter({ has: page.getByTestId('streams_name_input-input') });
    await body({ name, list, add: list.getByTestId('add-streams-config'), form });
  }); } finally {tracked.close();}
}
