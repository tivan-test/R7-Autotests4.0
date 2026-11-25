import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { participantName, withPair } from '../calls-and-stickers/call';
import { groupTile, infoPanel, openGroup, setOption } from '../conferences/group';
import { withThree } from '../group-permissions/group-access';

export function invitationDetails(page: Page) {
  // Техдолг: #invitation-modal; проверен: уникален и работает; ModalInvite.
  const modal = page.locator('#invitation-modal').filter({ visible: true });
  // Техдолг: .popup__message--link; проверен: уникален и работает; полный адрес в ModalInvite.
  const link = modal.locator('.popup__message--link');
  // Техдолг: .popup__content; проверен: уникален и работает; блоки отдельных действий копирования ModalInvite.
  const blocks = modal.locator('.popup__content');
  function copy(label: string) {
    const block = blocks.filter({ has: page.getByText(label, { exact: true }) });
    // Техдолг: .svg-icon__copy; проверен: уникален и работает; кнопка копирования внутри подписанного блока.
    return block.locator('.svg-icon__copy');
  }
  const phone = modal.getByText(/^Позвоните на единый номер .+ и наберите добавочный номер \*\d+\*$/i);
  const expiry = modal.getByText(/^Доступ по ссылке (?:не ограничен|до|действует до)/i);
  return { modal, link, phone, expiry, copy, close: () => modal.getByRole('button', { name: /^закрыть$/i }).click() };
}

export function accessPanel(panel: Locator) {
  const page = panel.page();
  const address = panel.getByTestId('access-link');
  const number = panel.getByTestId('chat-info-panel-external-number');
  const menu = page.getByTestId('context-menu').filter({ visible: true });
  return { address, number, menu, url: address.getByTestId('access-link-url'), expiry: address.getByTestId('access-link-text'),
    digits: number.getByTestId('extension-number-main'), action: (value: string) =>
      menu.getByTestId('context-menu-item').and(page.locator(`[data-option="${value}"]`)) };
}

export async function fullAddress(locator: Locator) {
  const text = (await locator.innerText()).trim();
  const url = URL.parse(text);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password || /…|\.\.\./.test(text)) {
    throw Error('Отображённый адрес приглашения неполный.');
  }
  return text;
}

export async function extensionDigits(locator: Locator) {
  const match = (await locator.innerText()).match(/(?:^|[^0-9])([0-9]+)(?:[^0-9]*)$/);
  if (!match) throw Error('В панели отсутствует выделенный добавочный номер.');
  return match[1];
}

export async function withLocalEditor(page: Page, body: (f: { editor: Locator; paste(): Promise<string> }) => Promise<void>) {
  const blank = await page.context().newPage();
  try {
    await blank.setContent('<label>Локальный редактор<textarea></textarea></label>');
    const editor = blank.getByRole('textbox', { name: 'Локальный редактор' });
    await expect(editor).toHaveValue('');
    await page.bringToFront();
    await body({ editor, async paste() {
      await blank.bringToFront();
      await editor.focus();
      await editor.press('ControlOrMeta+v');
      await expect.poll(() => editor.inputValue().then(t => t.length)).toBeGreaterThan(0);
      return editor.inputValue();
    } });
  } finally {
    try { await blank.getByRole('textbox').fill(''); } finally { await blank.close(); }
  }
}

type GroupInvite = {
  name: string; peer: Page; third?: Page; invite: ReturnType<typeof invitationDetails>;
  openOwnerPanel(): Promise<Locator>;
};

export async function withInvitedGroup(browser: Browser, owner: Page, testInfo: TestInfo,
  options: { link: boolean; extension: boolean; third?: boolean }, body: (f: GroupInvite) => Promise<void>) {
  async function run(peer: Page, third?: Page) {
    const name = 'TEST_Группа_' + crypto.randomUUID();
    const wizard = channelWizard(owner);
    let submitted = false;
    const invite = invitationDetails(owner);
    await withTestCleanup({ page: owner, testInfo, cleanup: async () => {
      if (!submitted) { await wizard.closeDraft(); return; }
      const recovery = await owner.context().newPage();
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
      await expect(groupTile(owner, name)).toHaveCount(0);
      await wizard.name.fill(name);
      await wizard.next.click();
      await setOption(wizard.form, 'Внешняя ссылка', options.link);
      await setOption(wizard.form, 'Добавочный номер', options.extension);
      await wizard.next.click();
      if (options.link) await setOption(wizard.form, 'Доступ к группе по заявкам', false);
      await wizard.next.click();
      await expect(wizard.title).toHaveText('Добавление участников');
      const chips = wizard.form.getByTestId('chip-item');
      await expect(chips).toHaveCount(0);
      await wizard.form.getByTestId('add-participants-search-input').fill(participantName(2));
      const row = wizard.form.getByTestId('contact-list-item').filter({ has: owner.getByTestId('participant-title').getByText(participantName(2), { exact: true }) });
      await row.click();
      await expect(row).toHaveAttribute('data-state', 'checked');
      await expect(chips).toHaveCount(1);
      await expect(chips).toHaveText(participantName(2));
      submitted = true;
      await wizard.form.getByRole('button', { name: /^создать$/i }).click();
      await expect(wizard.form).toBeHidden();
      if (options.link) await expect(invite.modal).toBeVisible();
      await expect(groupTile(peer, name)).toBeVisible();
      if (third) await expect(groupTile(third, name)).toHaveCount(0);
      await body({ name, peer, third, invite, async openOwnerPanel() {
        if (await invite.modal.isVisible()) await invite.close();
        await owner.goto('/chats');
        await openGroup(owner, name);
        const info = await infoPanel(owner, name);
        await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
        return info;
      } });
    });
  }
  if (options.third) await withThree(browser, owner, run);
  else await withPair(browser, owner, run);
}
