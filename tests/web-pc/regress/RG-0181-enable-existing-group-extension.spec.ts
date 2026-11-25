// Источник: Ввод ручных tests, строка a7b846ce-c87a-4347-bfe4-e66cc5994086
// Редакция: 74f96c98ee582316d4fc40bfd26140b4dc3104be5d5bb8f47bd864d000f5a6d8
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { editor } from '../fixtures/group-files/settings';
import { infoPanel } from '../fixtures/conferences/group';
import { accessPanel, extensionDigits } from '../fixtures/group-invitations/invited-group';
import { afterLinkSave } from '../fixtures/group-links/revisions/5e2f0f3f2ad17695/link';

test('RG-0181 Увидеть выделенный номер после включения в созданной группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (_peer, name) => {
    const initial = accessPanel(await infoPanel(page, name));
    await expect(initial.address).toBeHidden();
    await expect(initial.number).toBeHidden();
    const edit = editor(page);
    await edit.open(name);
    // Техдолг: .group-edit-list__link; проверен: уникален и работает; GroupRoomSettingsTabs, нужен testid строки номера.
    const option = edit.form.locator('.group-edit-list__link').filter({ hasText: 'Добавочный номер' });
    await expect(option).toBeVisible();
    await expect(option).toHaveText(/^\s*Добавочный\s+номер\s*0\s*$/i);
    await option.click();
    const control=edit.form.getByTestId('extension-number-switch-wrapper');
    const toggle = control.getByLabel('Добавочный номер', { exact: true });
    await expect(toggle).not.toBeChecked();
    await test.step('1. Включить «Добавочный номер».', async () => { await control.getByText('Добавочный номер',{exact:true}).click(); await expect(toggle).toBeChecked(); });
    await test.step('2. Сохранить.', () => edit.save.click());
    await test.step('3. Если осталась открыта общая форма, сохранить и её.', () => afterLinkSave(page));
    const panel = await test.step('4. Вновь открыть панель информации.', async () => { await page.goto('/chats'); await edit.open(name); await edit.cancel.click(); return infoPanel(page, name); });
    await test.step('5. Посмотреть строку номера.', async () => {
      const ui = accessPanel(panel);
      // Ожидание 1: После шага 5 выделенный группе номер показан в панели.
      await expect(ui.number).toBeVisible();
      expect(await extensionDigits(ui.digits)).toMatch(/^(?=\d*[1-9])\d+$/);
    });
  });
});
