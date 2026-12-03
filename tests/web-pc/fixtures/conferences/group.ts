import { expect, type Page, type Locator } from '@playwright/test';
import { channelWizard } from '../chat-dialogs/channel-wizard';
import { participantName } from '../calls-and-stickers/call';
import { requireExtensionNumberOff } from './required-extension-number';

export function groupTile(page: Page, name: string) {
  return page.getByTestId('chats-list').getByTestId('chat-item').filter({
    has: page.getByTestId('chat-name').getByText(name, { exact: true }),
  });
}

export async function openGroup(page: Page, name: string) {
  const tile = groupTile(page, name);
  await expect(tile).toHaveCount(1);
  await tile.click();
  await expect(tile).toHaveAttribute('data-state', 'active');
  await expect(page.getByTestId('chat-main').getByTestId('chat-keyboard-input')).toBeVisible();
}

export async function infoPanel(page: Page, group: string) {
  const panel = page.getByTestId('chat-info-panel');
  if (!(await panel.isVisible())) {
    // Техдолг: .js-info-panel-switch; проверен: уникален и работает; нужен testid переключателя сведений текущего чата.
    await page.getByTestId('chat-main').locator('.js-info-panel-switch').click();
  }
  await expect(panel.getByTestId('chat-info-panel-room-info').getByText(group, { exact: true })).toBeVisible();
  return panel;
}

export interface GroupOptions {
  hide?: boolean;
  hands?: boolean;
  meetingInfo?: boolean;
  requireExtensionNumberControl?: boolean;
}
export function thirdName() {
  const name = process.env.R7_USER3_FULL_NAME?.trim();
  if (!name) throw Error('Не задано отображаемое имя П3.');
  return name;
}
export async function setOption(scope: Locator, label: string, enabled: boolean) {
  const control = scope.getByLabel(label, { exact: true });
  await expect(control).toBeEnabled();
  if (await control.isChecked() !== enabled) await scope.getByText(label, { exact: true }).click();
  await expect.poll(() => control.isChecked()).toBe(enabled);
}

export function ownedGroup(page: Page, options: GroupOptions) {
  const invited = options.hands === undefined ? [participantName(2)] : [participantName(2), thirdName()];
  const name = `TEST_W06_${crypto.randomUUID()}`;
  let creationAttempted = false;
  return {
    name,
    async create() {
      const wizard = channelWizard(page);
      await wizard.openGroup();
      await expect(groupTile(page, name)).toHaveCount(0);
      await expect(wizard.form.getByLabel('Информационный канал', { exact: true })).not.toBeChecked();
      await wizard.name.fill(name);
      await wizard.next.click();
      // Техдолг: .component-ui__radio; проверен: уникален и работает; RG-0016. Нужен testid выбора типа звонка.
      const type = options.hands === undefined ? 'Звонок без модерации' : 'Звонок с модерацией';
      // Техдолг: .component-ui__radio; проверен: уникален и работает; RG-0016. Нужен testid выбора типа звонка.
      const option = wizard.form.locator('.component-ui__radio').filter({ hasText: type });
      if (!(await option.getByRole('radio').isChecked())) await option.getByText(type, { exact: true }).click();
      await expect(option.getByRole('radio')).toBeChecked();
      if (options.hands === undefined && options.hide !== undefined) await setOption(wizard.form, 'Скрыть участников без видео и аудио', options.hide);
      for (const label of ['Внешняя ссылка', 'Добавочный номер']) {
        if (label === 'Добавочный номер' && options.requireExtensionNumberControl) {
          await requireExtensionNumberOff(wizard.form);
          continue;
        }
        const setting = wizard.form.getByLabel(label, { exact: true });
        // Добавочный номер доступен не во всех конфигурациях; этой группе он не нужен.
        if (label === 'Добавочный номер' && await setting.count() === 0) continue;
        if (await setting.isChecked()) await wizard.form.getByText(label, { exact: true }).click();
        await expect(setting).not.toBeChecked();
      }
      await wizard.next.click();
      await expect(wizard.form.getByText('Разрешения', { exact: true })).toBeVisible();
      if (options.hands !== undefined) await setOption(wizard.form, 'Индикация поднятых рук для всех', options.hands);
      if (options.meetingInfo !== undefined) await setOption(wizard.form, 'Просмотр информации о совещании', options.meetingInfo);
      await wizard.next.click();
      const contacts = wizard.form.getByTestId('contact-list');
      const selected = contacts.getByTestId('contact-list-item').and(page.locator('[data-state="checked"]'));
      await expect(selected).toHaveCount(0);
      for (const name of invited) {
        await wizard.form.getByTestId('add-participants-search-input').fill(name);
        const peer = contacts.getByTestId('contact-list-item').filter({
          has: page.getByTestId('participant-title').getByText(name, { exact: true }),
        });
        await peer.click();
        await expect(peer).toHaveAttribute('data-state', 'checked');
      }
      const chips = wizard.form.getByTestId('chip-item');
      await expect(chips).toHaveCount(invited.length);
      for (const name of invited) await expect(chips.getByText(name, { exact: true })).toBeVisible();
      creationAttempted = true;
      await wizard.form.getByRole('button', { name: /^создать$/i }).click();
      await expect(wizard.form).toBeHidden();
      await openGroup(page, name);
      const info = await infoPanel(page, name);
      await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
      await info.getByTestId('action-button-close-info-panel').click();
    },
    async confirmMembers(second: Page) {
      await second.goto('/chats');
      await openGroup(second, name);
      const info = await infoPanel(second, name);
      const open = info.getByTestId('action-button-open-room-members');
      await expect(open).toContainText('Участники группы');
      await open.click();
      const details = second.getByTestId('info-panel-details');
      await expect(details.getByText('Участники группы', { exact: true })).toBeVisible();
      const rows = details.getByTestId('participant').getByTestId('participant-title');
      await expect(rows).toHaveCount(1 + invited.length);
      await expect.poll(() => rows.allInnerTexts().then(names =>
        names.map(text => text.replace(/^\s*\(я\)\s*/i, '').trim()).sort()
      )).toEqual([participantName(1), ...invited].sort());
      const allMembers = details.getByTestId('participant');
      for (const guest of invited) {
        const member = allMembers.filter({ has: second.getByTestId('participant-title').filter({ hasText: guest }) });
        await expect(member).toHaveCount(1);
        await expect(member.getByTestId('role-icon').and(second.locator('[data-state="admin"]'))).toBeHidden();
        await expect(member.getByTestId('role-icon').and(second.locator('[data-state="speaker"]'))).toBeHidden();
      }
      await second.goto('/chats');
      await openGroup(second, name);
    },
    async remove() {
      if (!creationAttempted) {
        if (options.requireExtensionNumberControl) await channelWizard(page).closeDraft();
        return;
      }
      const recovery = await page.context().newPage();
      recovery.setDefaultTimeout(8_000);
      recovery.setDefaultNavigationTimeout(15_000);
      try {
        await recovery.goto('/chats');
        await openGroup(recovery, name);
        const info = await infoPanel(recovery, name);
        await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
        const remove = info.getByTestId('action-button-delete-room');
        await expect(remove).toContainText('Удалить группу');
        await remove.click();
        const modal = recovery.getByTestId('modal').filter({ visible: true });
        await expect(modal).toContainText('Вы действительно хотите удалить группу?');
        await modal.getByRole('button', { name: /^да$/i }).click();
        await expect(groupTile(recovery, name)).toHaveCount(0);
      } finally { await recovery.close(); }
    },
  };
}

