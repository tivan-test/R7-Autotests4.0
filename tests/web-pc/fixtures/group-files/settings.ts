import { expect, type Page, type Browser, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { withPair } from '../calls-and-stickers/call';
import { ownedGroup, groupTile, openGroup, infoPanel } from '../conferences/group';

export { groupTile, openGroup, infoPanel };

export function editor(page: Page) {
  // Техдолг: .popup--group-settings; проверен: уникален и работает; RoomSettingsMainForm. Нужен testid существующих настроек.
  const form = page.locator('.popup--group-settings').filter({ visible: true });
  const name = form.getByTestId('create-group-name-input');
  // Техдолг: .js-group-desc; проверен: уникален и работает; RoomSettingsMainForm. Нужен testid многострочного описания.
  const description = form.locator('.js-group-desc');
  const save = form.getByRole('button', { name: /^сохранить$/i });
  const cancel = form.getByRole('button', { name: /^отменить$/i });
  const title = form.getByText('Редактирование группы', { exact: true });
  const tab = (label: string) => form.getByText(label, { exact: true });
  return { form, name, description, save, cancel, title, tab,
    async open(groupName: string) {
      await openGroup(page, groupName);
      const panel = await infoPanel(page, groupName);
      await expect(panel.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
      await panel.getByTestId('action-button-open-room-settings').click();
      await expect(title).toBeVisible();
      await expect(name).toHaveValue(groupName);
    },
    async saveParent() {
      await save.click();
      await expect(form).toBeHidden();
    },
    async saveIfParent() {
      await expect.poll(async () => await title.isVisible() || !await form.isVisible()).toBe(true);
      if (await title.isVisible()) { await save.click(); await expect(form).toBeHidden(); }
    },
    radio(label: string) {
      // Техдолг: .component-ui__radio; проверен: уникален и работает; TypeCallElements, нужен testid выбранного режима.
      return form.locator('.component-ui__radio').filter({ has: page.getByText(label, { exact: true }) }).getByRole('radio');
    },
  };
}

export async function withSettingsGroup(browser: Browser, page: Page, testInfo: TestInfo,
  body: (second: Page, name: string, newName: string) => Promise<void>, rename = false) {
  await withPair(browser, page, async second => {
    const group = ownedGroup(page, { meetingInfo: true });
    const newName = `TEST_Rename_${crypto.randomUUID()}`;
    let mayBeRenamed = false;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (mayBeRenamed) {
        const recovery = await page.context().newPage();
        try {
          await recovery.goto('/chats');
          await expect(recovery.getByTestId('chats-list')).toBeVisible();
          await expect.poll(async () => (await groupTile(recovery, newName).count()) + (await groupTile(recovery, group.name).count())).toBe(1);
          if (await groupTile(recovery, newName).count()) {
            await openGroup(recovery, newName);
            const panel = await infoPanel(recovery, newName);
            await expect(panel.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
            await panel.getByTestId('action-button-delete-room').click();
            const modal = recovery.getByTestId('modal').filter({ visible: true });
            await expect(modal).toContainText('Вы действительно хотите удалить группу?');
            await modal.getByRole('button', { name: /^да$/i }).click();
            await expect(groupTile(recovery, newName)).toHaveCount(0);
            return;
          }
        } finally { await recovery.close(); }
      }
      await group.remove();
    } }, async () => {
      await group.create();
      await group.confirmMembers(second);
      await expect(groupTile(page, newName)).toHaveCount(0);
      mayBeRenamed = rename;
      await body(second, group.name, newName);
    });
  });
}

export async function notifications(page: Page, name: string) {
  await openGroup(page, name);
  const panel = await infoPanel(page, name);
  const action = panel.getByTestId('action-button-toggle-notifications');
  await expect(action).toContainText('Получать уведомления');
  const switchControl = action.getByTestId('switch');
  await expect(switchControl).toBeVisible();
  return { panel, action, switchControl, async set(value: boolean) {
    if (await switchControl.getAttribute('data-state') !== String(value)) await action.click();
    await expect(switchControl).toHaveAttribute('data-state', String(value));
  } };
}
