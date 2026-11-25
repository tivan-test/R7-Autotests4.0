import { expect, type Page, type Browser, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../../../chat';
import { channelWizard } from '../../../chat-dialogs/channel-wizard';
import { participantName, withPair } from '../../../calls-and-stickers/call';
import { groupTile, infoPanel, openGroup, setOption } from '../../../conferences/group';
import { editor } from '../../../group-files/settings';
import { choosePerson } from '../../../group-search/revisions/9c8d8b539f18f332/members';
import { withThree } from '../../../group-permissions/group-access';
import { invitationDetails, fullAddress } from '../../../group-invitations/invited-group';

function durationOption(page: Page, label: string) {
  // Техдолг: .select-menu; проверен: уникален и работает; SelectPanelComponent открывает отдельный overlay.
  const menu = page.locator('.select-menu').filter({ visible: true });
  return menu.getByText(label, { exact: true });
}

export async function prepareTimedGroup(page: Page, name: string, mark: (step: string) => void = () => {}) {
  const wizard = channelWizard(page);
  mark('open-wizard');
  await wizard.openGroup();
  await expect(groupTile(page, name)).toHaveCount(0);
  mark('group-name');
  await wizard.name.fill(name);
  await wizard.next.click();
  mark('external-link');
  await setOption(wizard.form, 'Внешняя ссылка', true);
  mark('extension');
  await setOption(wizard.form, 'Добавочный номер', false);
  {
    // Техдолг: #group-link-attributes-timeout-select; проверен: уникален и работает; RG-0019, нужен testid срока.
    const duration = wizard.form.locator('#group-link-attributes-timeout-select');
    // Техдолг: a.js-select-value; проверен: уникален и работает; RG-0019, нужен testid выбранного срока.
    const selected = duration.locator('a.js-select-value');
    // Техдолг: .select__text; проверен: уникален и работает; точная подпись SelectComponent без пробелов/иконки у родителя.
    const shown = selected.locator('.select__text');
    mark('duration-current');
    if ((await shown.innerText()).trim().toLowerCase() !== '2 часа') {
      mark('duration-open');
      await selected.click();
      mark('duration-option');
      const choice = durationOption(page, '2 часа');
      // Техдолг: .select-menu__text; проверен: уникален и работает; SelectPanelComponent содержит только подписи вариантов срока.
      const labels = page.locator('.select-menu__text').filter({ visible: true });
      const known = ['2 часа', '1 день', '7 дней', '3 месяца', 'без срока'];
      const options = (await labels.allInnerTexts()).map(t => known.indexOf(t.trim().toLowerCase())).filter(n => n >= 0);
      await choice.click();
      const state = known.indexOf((await shown.innerText()).trim().toLowerCase());
      mark('duration-selected-value-' + state + '-options-' + options.join('-'));
    }
    await expect(shown).toHaveText('2 часа');
  }
  mark('permissions');
  await wizard.next.click();
  mark('open-members');
  await wizard.next.click();
  await expect(wizard.title).toHaveText('Добавление участников');
  const chips = wizard.form.getByTestId('chip-item');
  await expect(chips).toHaveCount(0);
  mark('select-peer');
  await choosePerson(wizard.form, participantName(2));
  await expect(chips).toHaveCount(1);
  await expect(chips.getByText(participantName(2), { exact: true })).toBeVisible();
  return wizard;
}

export async function timedInvitation(browser: Browser, page: Page, testInfo: TestInfo, three: boolean,
  body: (f: { name: string; createdAt: number; invite: ReturnType<typeof invitationDetails>; url: string; third?: Page }) => Promise<void>) {
  async function run(_peer: Page, third?: Page) {
    const name = 'TEST_W19_' + crypto.randomUUID();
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
      await prepareTimedGroup(page, name);
      submitted = true;
      const createdAt = await page.evaluate(() => Date.now());
      await wizard.form.getByRole('button', { name: /^создать$/i }).click();
      await expect(invite.modal).toBeVisible();
      const url = await fullAddress(invite.link);
      await body({ name, createdAt, invite, url, third });
    });
  }
  if (three) await withThree(browser, page, run);
  else await withPair(browser, page, run);
}

export async function linkSettings(page: Page, name: string) {
  const edit = editor(page);
  await edit.open(name);
  await edit.tab('Доступ по ссылке').click();
  // Техдолг: #view-group-link-duration; проверен: уникален и работает; ModalEditLink, нужен testid текущего срока.
  const current = edit.form.locator('#view-group-link-duration');
  // Техдолг: #view-group-link-until; проверен: уникален и работает; ModalEditLink, нужен testid времени окончания.
  const until = edit.form.locator('#view-group-link-until');
  // Техдолг: #edit-button-group-link-attributes; проверен: уникален и работает; ModalEditLink, нужен testid редактирования срока.
  const pencil = edit.form.locator('#edit-button-group-link-attributes');
  // Техдолг: #group-link-attributes-timeout-select; проверен: уникален и работает; EditLinkElements, нужен testid срока.
  const duration = edit.form.locator('#group-link-attributes-timeout-select');
  // Техдолг: a.js-select-value; проверен: уникален и работает; EditLinkElements, нужен testid текущего значения.
  const select = duration.locator('a.js-select-value');
  return { ...edit, current, until, pencil, async choose(value: '1 день' | '2 часа') {
    if (!await select.isVisible()) await pencil.click();
    await select.click();
    await durationOption(page, value).click();
    // Техдолг: .select__text; проверен: уникален и работает; подпись выбранного значения SelectComponent.
    await expect(select.locator('.select__text')).toHaveText(value);
  } };
}

export async function afterLinkSave(page: Page) {
  const invite = invitationDetails(page);
  const edit = editor(page);
  await expect.poll(async () => await invite.modal.isVisible() || await edit.title.isVisible() || !await edit.form.isVisible()).toBe(true);
  if (await invite.modal.isVisible()) await invite.close();
  if (await edit.title.isVisible()) await edit.saveParent();
}

export function minuteFormats(page: Page, at: number) {
  return page.evaluate(at => {
    const t = new Date(at), pad = (v: number) => String(v).padStart(2, '0');
    const y = t.getFullYear(), m = pad(t.getMonth()+1), d = pad(t.getDate()), h = t.getHours(), minutes = pad(t.getMinutes());
    const dates = [`${d}.${m}.${y}`, `${m}/${d}/${y}`, `${d}/${m}/${y}`, `${y}/${m}/${d}`, `${y}-${m}-${d}`];
    const times = [`${h}:${minutes}`, `${pad(h)}:${minutes}`, `${pad(h%12 || 12)}:${minutes} ${h<12 ? 'am' : 'pm'}`];
    return dates.flatMap(date => times.map(time => date+' '+time));
  }, at);
}
