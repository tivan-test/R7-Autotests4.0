import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { participant } from '../../../../automation/runner/accounts';
import { browserIdForProject } from '../../../../automation/runner/selection';
import { withPair } from '../calls-and-stickers/call';
import { groupTile, infoPanel, openGroup, ownedGroup, setOption, thirdName } from '../conferences/group';
import { withTestCleanup } from '../chat';
import { groupSettings, sendGroupText } from '../group-notifications/group-management';

export async function withThree(browser: Browser, owner: Page, body: (second: Page, third: Page) => Promise<void>,
  browserId = browserIdForProject(test.info().project.name)) {
  await withPair(browser, owner, async second => {
    const ctx = await participant(browser, 3, { browserId });
    try {
      // Match the other roles: a missing guest action must leave time for owned-group cleanup.
      ctx.setDefaultTimeout(10_000);
      ctx.setDefaultNavigationTimeout(20_000);
      const third = await ctx.newPage();
      await third.goto('/contacts');
      await third.getByTestId('header-profile-avatar').click();
      // Техдолг: .user-profile; проверен: уникален и работает; проверка личности третьего аккаунта.
      await expect(third.locator('.user-profile').getByText(thirdName(), { exact: true })).toBeVisible();
      await third.goto('/chats');
      await body(second, third);
    } finally { await ctx.close(); }
  }, browserId);
}

async function enableAccess(page: Page, name: string, requests: boolean) {
  const settings = await groupSettings(page, name);
  await settings.form.getByText('Доступ по ссылке', { exact: true }).click();
  await setOption(settings.form, 'Внешняя ссылка', true);
  await settings.save.click();
  // Техдолг: #invitation-modal; проверен: уникален и работает; ModalInvite подтверждает выдачу ссылки.
  const invitation = page.locator('#invitation-modal').filter({ visible: true });
  await invitation.getByRole('button', { name: /^закрыть$/i }).click();
  await page.goto('/chats');
  const s = await groupSettings(page, name);
  await s.form.getByText('Разрешения', { exact: true }).click();
  await setOption(s.form, 'Доступ к группе по заявкам', requests);
  if (requests) await setOption(s.form, 'Просмотр чата гостевыми пользователями', false);
  await s.save.click();
  await expect(s.form).toBeHidden();
  const info = await infoPanel(page, name);
  const link = info.getByTestId('access-link-url');
  await expect(link).toBeVisible();
  const url = new URL((await link.innerText()).trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('Неверный адрес ссылки группы.');
  await info.getByTestId('access-link').click({ button: 'right' });
  const copy = page.getByTestId('context-menu-item').and(page.locator('[data-option="copy-link"]'));
  await copy.click();
  await expect(copy).toBeHidden();
  return url.href;
}

export function invitationUi(page: Page, name: string) {
  // Техдолг: .popup--group-info; проверен: уникален и работает; приглашение PopupInviteInfo.
  const modal = page.locator('.popup--group-info').filter({ has: page.getByText(name, { exact: true }), visible: true });
  const pending = page.getByText('Заявка на вступление подана. Ожидайте подтверждение администратора', { exact: true });
  return { modal, pending, join: modal.getByRole('button', { name: /^вступить$/i }),
    request: modal.getByRole('button', { name: /^подать заявку$/i }) };
}

async function requestRow(owner: Page, name: string) {
  await owner.goto('/chats');
  await openGroup(owner, name);
  const info = await infoPanel(owner, name);
  await info.getByTestId('action-button-open-requests').click();
  const list = owner.getByTestId('access-requests-list');
  await expect(list).toBeVisible();
  return list.getByTestId('access-request-item').filter({ has: owner.getByTestId('access-request-name').getByText(thirdName(), { exact: true }) });
}

async function decide(owner: Page, name: string, accept: boolean, ifPending = false) {
  const row = await requestRow(owner, name);
  if (ifPending && !(await row.isVisible())) return;
  const title = accept ? 'Принять' : 'Отклонить';
  await row.getByTestId('access-request-name').click({ button: 'right' });
  const option = owner.getByTestId('context-menu-item').and(owner.locator(`[data-option="${accept ? 'ACCEPT' : 'REJECT'}"]`));
  await option.click();
  const modal = owner.getByTestId('modal');
  await expect(modal.getByTestId('modal-body')).toContainText(thirdName());
  await modal.getByRole('button', { name: new RegExp('^'+title+'$', 'i') }).click();
  await expect(row).toHaveCount(0);
}

export async function withInvitation(browser: Browser, owner: Page, testInfo: TestInfo, requests: boolean,
  body: (f: { guest: Page; name: string; url: string; text: string; ui: ReturnType<typeof invitationUi>;
    submit(): Promise<void>; selectRequest(): Promise<void>; decide(accept: boolean): Promise<void> }) => Promise<void>) {
  await withThree(browser, owner, async (second, guest) => {
    const group = ownedGroup(owner, {});
    await withTestCleanup({ page: owner, testInfo, cleanup: () => group.remove() }, async () => {
      await group.create();
      await group.confirmMembers(second);
      const name = group.name;
      await expect(groupTile(guest, name)).toHaveCount(0);
      const text = 'TEST_Доступ_' + crypto.randomUUID();
      await sendGroupText(owner, text);
      const url = await enableAccess(owner, name, requests);
      const ui = invitationUi(guest, name);
      let submitted = false;
      await withTestCleanup({ page: owner, testInfo, cleanup: async () => {
        if (submitted) await decide(owner, name, false, true);
      } }, () => body({ guest, name, url, text, ui, async submit() {
        await guest.goto(url);
        await expect(ui.modal).toBeVisible();
        submitted = true;
        await ui.request.click();
        // Техдолг: .popup--confirmation; проверен: уникален и работает; подтверждение подачи из PopupInviteInfo.ModalConfirm.
        const success = guest.locator('.popup--confirmation').filter({ hasText: 'Заявка на вступление в группу подана' });
        await expect(success).toBeVisible();
        await success.getByRole('button', { name: /^закрыть$/i }).click();
      }, async selectRequest() { await expect(await requestRow(owner, name)).toBeVisible(); },
      async decide(accept) { await decide(owner, name, accept); submitted = false; } }));
    });
  });
}
