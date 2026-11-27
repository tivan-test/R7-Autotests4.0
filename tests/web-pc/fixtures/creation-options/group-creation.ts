import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { withClosedWizard } from '../call-history/group-channel-form';
import { groupTile, infoPanel, setOption } from '../conferences/group';
import { participantName } from '../calls-and-stickers/call';
import { withTestCleanup } from '../chat';

export async function withGroupForm(page: Page, testInfo: TestInfo,
  body: (f: ReturnType<typeof formControls>) => Promise<void>) {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await body(formControls(page,wizard));
  });
}
type Wizard = ReturnType<typeof import('../call-history/group-channel-form').channelWizard>;
function formControls(page: Page, w: Wizard) {
  const {form, next} = w;
  const search = form.getByTestId('add-participants-search-input');
  const chips = form.getByTestId('chip-list').getByTestId('chip-item');
  const nameRow = (name: string) => form.getByTestId('contact-list-item').filter({
    has: page.getByTestId('participant-title').getByText(name, { exact: true }) });
  const create = form.getByRole('button', { name: /^создать$/i });
  const back = form.getByRole('button', { name: /^назад$/i });
  async function chooseType(label: string) {
    // Техдолг: .component-ui__radio; проверен: уникален и работает; тип группового звонка в ModalEditGroup.
    const row = form.locator('.component-ui__radio').filter({ hasText: label });
    await row.getByText(label, { exact: true }).click();
    await expect(row.getByRole('radio')).toBeChecked();
  }
  async function members() {
    await next.click();
    await setOption(form, 'Внешняя ссылка', false);
    if (await form.getByTestId('extension-number-switch-wrapper').isVisible()) await setOption(form, 'Добавочный номер', false);
    await next.click();
    await expect(form.getByText('Разрешения', { exact: true })).toBeVisible();
    await next.click();
    await expect(search).toBeVisible();
    await expect(chips).toHaveCount(0);
  }
  async function select(name: string) {
    await search.fill(name);
    const row = nameRow(name);
    await row.click();
    await expect(row).toHaveAttribute('data-state', 'checked');
    await expect(chips.getByText(name, { exact: true })).toBeVisible();
  }
  return { ...w, search, chips, nameRow, create, back, chooseType, members, select };
}

export const titleOf = (page: Page) => {
  // Техдолг: .heading__name; проверен: уникален и работает; название открытого чата в BaseHeaderElements.
  return page.getByTestId('chat-main').locator('.heading__name').filter({ visible: true });
};
export async function closeOptionalInvite(page: Page) {
  // Техдолг: #invitation-modal; проверен: уникален и работает; окно приглашения после подтверждения создания.
  const popup = page.locator('#invitation-modal').filter({ visible: true });
  if (await popup.isVisible()) await popup.getByRole('button', { name: /^закрыть$/i }).click();
  await expect(popup).toBeHidden();
}

export async function withCreatedGroup(page: Page, testInfo: TestInfo, blank: boolean, others: string[],
  body: (f: ReturnType<typeof formControls>, name: string, submit: (button: Locator) => Promise<void>) => Promise<void>) {
  const marker = 'TEST_Проверка_' + crypto.randomUUID();
  const name = blank ? '' : 'TEST_Группа_' + crypto.randomUUID();
  await withGroupForm(page, testInfo, async f => {
    await f.name.fill(name);
    await f.description.fill(marker);
    let submitted = false;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (!submitted) return;
      await closeOptionalInvite(page);
      await expect(f.form).toBeHidden();
      const title = titleOf(page);
      await expect(title).toBeVisible();
      const observed = (await title.innerText()).trim();
      if (name) expect(observed).toBe(name);
      else expect(observed).toMatch(/^Встреча_\d{2}\.\d{2}\.\d{4}_\d{2}:\d{2}$/);
      let info = await infoPanel(page, observed);
      await expect(info.getByText(marker, { exact: true })).toBeVisible();
      await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
      await info.getByTestId('action-button-open-room-members').click();
      const names = page.getByTestId('info-panel-details').getByTestId('participant-title');
      const expected = [participantName(1), ...others].sort();
      await expect.poll(() => names.allInnerTexts().then(values => values.map(v => v.replace(/\(я\)/gi,'').trim()).sort())).toEqual(expected);
      const url = page.url();
      await page.goto(url);
      await expect(titleOf(page)).toHaveText(observed);
      info = await infoPanel(page,observed);
      await expect(info.getByText(marker, { exact: true })).toBeVisible();
      await info.getByTestId('action-button-delete-room').click();
      const modal = page.getByTestId('modal').filter({ hasText: 'Вы действительно хотите удалить группу?' });
      await modal.getByRole('button', { name: /^да$/i }).click();
      await expect(modal).toBeHidden();
      if (name) await expect(groupTile(page, name)).toHaveCount(0);
    } }, () => body(f,name,async button => {
      submitted = true;
      await button.click();
      await expect(f.form).toBeHidden();
    }));
  });
}
