import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../../../chat';
import { channelWizard } from '../../../chat-dialogs/channel-wizard';
import { callModal, callView, participantName, withPair } from '../../../calls-and-stickers/call';
import { conference, confirmDevices, connectGroup } from '../../../calls-and-stickers/revisions/27cdda669d13b44b/group-call';
import { groupTile, infoPanel, openGroup, setOption } from '../../../conferences/group';
import { groupSettings } from '../../../group-notifications/group-management';
import { sendGroupText } from '../../../group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { choosePerson, members } from '../../../group-search/revisions/9c8d8b539f18f332/members';
import { reactions } from '../../../group-numbers/rendered-message-reactions';
import { withConferenceSignals } from '../../../calls-and-stickers/conference-signals';

type ClosedGroup = { name: string; peer: Page; create(): Promise<void>; start(): Promise<void>; confirmRemoval(): Promise<void> };
type Options = { staged?: boolean; chatReactions?: boolean; requireMedia?: boolean };

export async function assertSavedReactionPermissions(page: Page, name: string, chatReactions: boolean) {
  await page.reload();
  const { form, field, cancel } = await groupSettings(page, name);
  await form.getByText('Разрешения', { exact: true }).click();
  await expect(form.getByLabel('Реакции', { exact: true }), 'Сохранённое разрешение «Реакции»')
    .toBeChecked({ checked: chatReactions });
  await expect(form.getByLabel('Реакции в звонке', { exact: true }), 'Сохранённое разрешение «Реакции в звонке»')
    .toBeChecked({ checked: !chatReactions });
  // Settings Cancel returns from Permissions to the parent editor before closing it.
  await cancel.click();
  await expect(field.filter({ visible: true })).toHaveValue(name);
  await cancel.click();
  await expect(form).toBeHidden();
  const panel = page.getByTestId('chat-info-panel');
  if (await panel.isVisible()) await panel.getByTestId('action-button-close-info-panel').click();
  await expect(panel).toBeHidden();
  await expect(groupTile(page, name)).toHaveAttribute('data-state', 'active');
}

export async function withClosedGroup(browser: Browser, page: Page, testInfo: TestInfo, options: Options,
  body: (group: ClosedGroup) => Promise<void>) {
  await withPair(browser, page, async peer => {
    const name = 'TEST_W21_' + crypto.randomUUID();
    const wizard = channelWizard(page);
    let submitted = false, removalRequested = false, callAttempted = false;
    const firstCall = conference(page, name);
    async function remove() {
      if (!submitted) { await wizard.closeDraft(); return; }
      const recovery = await page.context().newPage();
      try {
        await recovery.goto('/chats');
        await expect(recovery.getByTestId('chats-list')).toBeVisible();
        if (!removalRequested || await groupTile(recovery, name).isVisible()) {
          await openGroup(recovery, name);
          const info = await infoPanel(recovery, name);
          await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
          await info.getByTestId('action-button-delete-room').click();
          await removalDialog(recovery).getByRole('button', { name: /^да$/i }).click();
          // The click starts DELETE; room_deleted removes this exact tile after the server accepts it.
          await expect(groupTile(recovery, name), 'Своя группа исчезла до перехода со страницы удаления').toHaveCount(0);
        }
        for (const [index, actor] of [recovery, peer].entries()) {
          await actor.goto('/chats');
          await expect(actor.getByTestId('chats-list')).toBeVisible();
          await expect(groupTile(actor, name), `П${index + 1} не видит удалённую группу после загрузки списка`).toHaveCount(0);
        }
      } finally { await recovery.close(); }
    }
    await withConferenceSignals([page, peer], testInfo, captureSignals => withTestCleanup({ page, testInfo, cleanup: async () => {
      try {
        if (callAttempted) {
          if (await firstCall.view.isVisible()) await firstCall.end();
          else {
            const incoming = callModal(peer), outgoing = callModal(page);
            if (await outgoing.modal.isVisible()) await outgoing.hangup.click();
            else if (await incoming.modal.isVisible()) await incoming.hangup.click();
          }
          for (const actor of [page, peer]) {
            await expect(callView(actor)).toBeHidden();
            await expect(callModal(actor).modal).toBeHidden();
          }
        }
      } finally { await remove(); }
    } }, async () => {
      if (options.requireMedia) await Promise.all([confirmDevices(page, false), confirmDevices(peer, false)]);
      await wizard.openGroup();
      await expect(groupTile(page, name)).toHaveCount(0);
      await expect(wizard.form.getByLabel('Информационный канал', { exact: true })).not.toBeChecked();
      await wizard.name.fill(name);
      await wizard.next.click();
      await setOption(wizard.form, 'Внешняя ссылка', false);
      if (await wizard.form.getByTestId('extension-number-switch-wrapper').isVisible()) {
        await setOption(wizard.form, 'Добавочный номер', false);
      }
      await wizard.next.click();
      if (options.chatReactions !== undefined) {
        await setOption(wizard.form, 'Реакции', options.chatReactions);
        await setOption(wizard.form, 'Реакции в звонке', !options.chatReactions);
      }
      await wizard.next.click();
      await expect(wizard.title).toHaveText('Добавление участников');
      const chips = wizard.form.getByTestId('chip-item');
      await expect(chips).toHaveCount(0);
      if (options.staged) expect(participantName(2)).toBe('Второй Авто Тестович');
      await choosePerson(wizard.form, participantName(2));
      await expect(chips).toHaveCount(1);
      await expect(chips).toHaveText(participantName(2));
      const group: ClosedGroup = { name, peer, async create() {
        submitted = true;
        await wizard.form.getByRole('button', { name: /^создать$/i }).click();
        await expect(wizard.form).toBeHidden();
        await openGroup(page, name);
        const panel = await infoPanel(page, name);
        await expect(panel.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
        await panel.getByTestId('action-button-close-info-panel').click();
        const list = members(peer);
        try { await list.open(name); }
        catch (error) {
          // Capture the failing participant before owner cleanup removes the group.
          try {
            const state = await peer.evaluate(name => {
              const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
              const visible = (el: HTMLElement) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
              const exactVisible = (el: HTMLElement, text: string) => [el, ...el.querySelectorAll<HTMLElement>('*')]
                .some(child => visible(child) && child.textContent?.replace(/\s+/g, ' ').trim() === text);
              const details = all('info-panel-details');
              const groupInfo = all('chat-info-panel-room-info');
              const titles = details.flatMap(el => [...el.querySelectorAll<HTMLElement>('[data-testid="info-panel-details-title"]')]);
              const exactTitles = (text: string) => titles.filter(el => el.textContent?.replace(/\s+/g, ' ').trim() === text);
              return {
                documentVisibility: document.visibilityState, atChatsPath: location.pathname === '/chats',
                exactTargetTileActive: all('chat-item').some(tile => tile.dataset.state === 'active' &&
                  tile.querySelector('[data-testid="chat-name"]')?.textContent?.trim() === name),
                exactGroupPanel: groupInfo.some(el => exactVisible(el, name)),
                memberButtons: all('action-button-open-room-members').length,
                visibleMemberButtons: all('action-button-open-room-members').filter(visible).length,
                detailsDrawers: details.length, visibleDetailsDrawers: details.filter(visible).length,
                groupTitlePresent: exactTitles('Участники группы').length > 0,
                groupTitleVisible: exactTitles('Участники группы').some(visible),
                channelTitlePresent: exactTitles('Участники канала').length > 0,
                channelTitleVisible: exactTitles('Участники канала').some(visible),
                participantRows: details.reduce((sum, el) => sum + el.querySelectorAll('[data-testid="participant"]').length, 0),
                neutralChat: all('chat-main').some(el => exactVisible(el, 'Выберите чат для начала общения!')),
                visibleEditors: all('chat-keyboard-input').filter(visible).length,
              };
            }, name);
            await testInfo.attach('members-open-P2-state', { body: JSON.stringify(state), contentType: 'application/json' });
          } catch { /* Optional observations must not replace the original assertion. */ }
          try {
            await testInfo.attach('members-open-P2-before-cleanup', { body: await peer.screenshot({ timeout: 2000 }), contentType: 'image/png' });
          } catch { /* Keep the original assertion if this page cannot be captured. */ }
          throw error;
        }
        await list.exact([participantName(1), participantName(2)]);
        await peer.goto('/chats');
        await openGroup(peer, name);
        if (options.chatReactions !== undefined) await assertSavedReactionPermissions(page, name, options.chatReactions);
      }, async start() {
        callAttempted = true;
        try { await connectGroup(page, peer, name); }
        catch (error) { await captureSignals(); throw error; }
      }, async confirmRemoval() {
        const dialog = removalDialog(page);
        await expect(dialog).toBeVisible();
        removalRequested = true;
        await dialog.getByRole('button', { name: /^да$/i }).click();
        await expect(dialog).toBeHidden();
      } };
      if (!options.staged) await group.create();
      await body(group);
    }));
  });
}

export function removalDialog(page: Page) {
  return page.getByTestId('modal').filter({ has: page.getByText('Вы действительно хотите удалить группу?', { exact: true }) });
}
export async function menuRemove(page: Page, name: string) {
  const tile = groupTile(page, name);
  await expect(tile).toBeVisible();
  await tile.click({ button: 'right' });
  const menu = page.getByTestId('context-menu').filter({ visible: true });
  await expect(menu).toBeVisible();
  return menu.getByText('Удалить', { exact: true });
}

export async function controlMessage(page: Page, group: ClosedGroup) {
  const text = 'TEST_Реакция_' + crypto.randomUUID();
  await sendGroupText(page, text);
  const mine = reactions(page, text), theirs = reactions(group.peer, text);
  await expect(theirs.msg).toBeVisible();
  return { mine, theirs };
}
