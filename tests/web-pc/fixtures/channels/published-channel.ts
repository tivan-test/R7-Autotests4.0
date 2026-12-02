import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { participantName, withPair } from '../calls-and-stickers/call';
import { withTestCleanup } from '../chat';

export function channelTile(page: Page, name: string) {
  return page.getByTestId('chats-list').getByTestId('chat-item').filter({
    has: page.getByTestId('chat-name').getByText(name, { exact: true }),
  });
}

export async function openChannel(page: Page, name: string) {
  const tile = channelTile(page, name);
  await expect(tile).toHaveCount(1);
  await tile.click();
  await expect(tile).toHaveAttribute('data-state', 'active');
  await expect(page.getByTestId('messages-list')).toBeVisible();
}

async function infoFor(page: Page, name: string) {
  const info = page.getByTestId('chat-info-panel');
  if (!(await info.isVisible())) {
    // Техдолг: .js-info-panel-switch; проверен: уникален и работает; переключатель сведений InfoPanelCommunity.
    await page.getByTestId('chat-main').locator('.js-info-panel-switch').click();
  }
  await expect(info.getByTestId('chat-info-panel-room-info').getByText(name, { exact: true })).toBeVisible();
  return info;
}

async function toggleOption(form: Locator, label: string, enabled: boolean) {
  const option = form.getByLabel(label, { exact: true });
  if (await option.isChecked() !== enabled) await form.getByText(label, { exact: true }).click();
  await expect(option).toBeChecked({ checked: enabled });
}

export async function withOwnedChannel(browser: Browser, page: Page, testInfo: TestInfo, discussions: boolean,
  body: (channel: ReturnType<typeof channelActions>, second: Page) => Promise<void>) {
  await withPair(browser, page, async second => {
    const channel = channelActions(page);
    await withTestCleanup({ page, testInfo, cleanup: channel.remove }, async () => {
      await channel.prepare(discussions);
      await body(channel, second);
    });
  });
}

function channelActions(page: Page) {
  const name = 'TEST_Канал_' + crypto.randomUUID();
  const wizard = channelWizard(page);
  let submitted = false;
  async function closeInvite() {
    // Техдолг: #invitation-modal; проверен: уникален и работает; ModalInvite страницы создания.
    const invitation = page.locator('#invitation-modal').filter({ visible: true });
    if (await invitation.isVisible()) await invitation.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(invitation).toBeHidden();
  }
  async function prepare(discussions: boolean) {
    await wizard.openGroup();
    await expect(channelTile(page, name)).toHaveCount(0);
    await wizard.switchToChannel();
    await wizard.name.fill(name);
    await wizard.next.click();
    await expect(wizard.title).toHaveText('Создание канала');
    await toggleOption(wizard.form, 'Внешняя ссылка', false);
    await wizard.next.click();
    await expect(wizard.title).toHaveText('Разрешения');
    await toggleOption(wizard.form, 'Обсуждения', discussions);
    await toggleOption(wizard.form, 'Реакции', true);
    await wizard.next.click();
    await expect(wizard.title).toHaveText('Добавление участников');
    const contacts = wizard.form.getByTestId('contact-list');
    const selected = contacts.getByTestId('contact-list-item').and(page.locator('[data-state="checked"]'));
    await expect(selected).toHaveCount(0);
    await wizard.form.getByTestId('add-participants-search-input').fill(participantName(2));
    const peer = contacts.getByTestId('contact-list-item').filter({
      has: page.getByTestId('participant-title').getByText(participantName(2), { exact: true }),
    });
    await peer.click();
    await expect(peer).toHaveAttribute('data-state', 'checked');
    await expect(selected).toHaveCount(1);
    await expect(wizard.form.getByTestId('chip-item')).toHaveCount(1);
  }
  async function submit() {
    submitted = true;
    await wizard.form.getByRole('button', { name: 'Создать', exact: true }).click();
    await expect(wizard.form).toBeHidden();
    await expect(channelTile(page, name)).toBeVisible();
  }
  async function checkMembers() {
    const info = await infoFor(page, name);
    await expect(info.getByText('Вы создатель этого канала', { exact: true })).toBeVisible();
    await info.getByTestId('action-button-open-room-members').click();
    const members = page.getByTestId('info-panel-details').getByTestId('participant');
    const titles = members.getByTestId('participant-title');
    await expect(members).toHaveCount(2);
    await expect.poll(() => titles.allInnerTexts().then(items => items.map(i =>
      i.replace(/^\s*\(я\)\s*|\s*\(я\)\s*$/gi, '').trim()).sort())).toEqual([participantName(1), participantName(2)].sort());
    const ordinary = members.filter({ has: page.getByTestId('participant-title').getByText(participantName(2), { exact: true }) });
    await expect(ordinary).toHaveCount(1);
    await expect(ordinary.getByTestId('role-icon').and(page.locator('[data-state="admin"]'))).toHaveCount(0);
    await page.goto('/chats');
    await openChannel(page, name);
  }
  async function remove() {
    if (!submitted) { await wizard.closeDraft(); return; }
    const recovery = await page.context().newPage();
    try {
      await recovery.goto('/chats');
      await openChannel(recovery, name);
      const info = await infoFor(recovery, name);
      await expect(info.getByText('Вы создатель этого канала', { exact: true })).toBeVisible();
      const remove = info.getByTestId('action-button-delete-room');
      await expect(remove).toContainText('Удалить канал');
      await remove.click();
      const modal = recovery.getByTestId('modal').filter({ hasText: 'Вы действительно хотите удалить канал?' });
      await modal.getByRole('button', { name: 'Да', exact: true }).click();
      await expect(channelTile(recovery, name)).toHaveCount(0);
    } finally { await recovery.close(); }
  }
  return { name, prepare, submit, closeInvite, checkMembers, remove };
}

export function messageText(scope: Page | Locator, value: string) {
  // The rendered fragment can also contain formatting or time text. The generated token includes its UUID.
  return scope.getByTestId('message-text').filter({ hasText: value });
}

export function postBubble(page: Page, text: string) {
  return page.getByTestId('messages-list').getByTestId('message-bubble-wrapper').filter({
    has: messageText(page, text),
  });
}

export async function writePost(page: Page, text: string) {
  const input = page.getByTestId('chat-main').getByTestId('chat-keyboard-input');
  await expect(input).toBeEditable();
  await input.fill(text);
  await input.press('Enter');
  const bubble = postBubble(page, text);
  await expect(bubble).toBeVisible();
  return bubble;
}

export async function openThread(page: Page, channel: string, post: string) {
  await postBubble(page, post).getByTestId('message-thread').click();
  const drawer = page.getByTestId('chat-main').filter({ has: page.getByRole('heading', { name: 'Обсуждение в ' + channel, exact: true }) });
  await expect(drawer.getByTestId('message-thread-start')).toBeVisible();
  await expect(messageText(drawer, post)).toBeVisible();
  return drawer;
}

export async function withPublishedChannel(browser: Browser, page: Page, testInfo: TestInfo, discussions: boolean,
  prefix: string, body: (second: Page, name: string, text: string) => Promise<void>) {
  await withOwnedChannel(browser, page, testInfo, discussions, async (channel, second) => {
    await channel.submit();
    await channel.closeInvite();
    await openChannel(page, channel.name);
    await channel.checkMembers();
    await second.goto('/chats');
    await expect(channelTile(second, channel.name)).toBeVisible();
    await expect(channelTile(second, channel.name)).not.toHaveAttribute('data-state', 'active');
    const text = prefix + '_' + crypto.randomUUID();
    await writePost(page, text);
    await body(second, channel.name, text);
  });
}
