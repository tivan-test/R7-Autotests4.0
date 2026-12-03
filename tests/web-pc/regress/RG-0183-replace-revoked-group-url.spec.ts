// Источник: Ввод ручных tests, строка ae99f6b5-b7aa-488a-9717-f13c1d42fbd8
// Редакция: 730cb65b6ff61467abf296a082319006c9d24dec7c9745f59ebc33ac94f68dca
import { expect, test } from '@playwright/test';
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';
import { withInvitedGroup, accessPanel, fullAddress } from '../fixtures/group-invitations/invited-group';
import { linkSettings, afterLinkSave } from '../fixtures/group-links/revisions/5e2f0f3f2ad17695/link';

test('RG-0183 Выдать новую ссылку на группу взамен отозванной', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false, third: true }, async f => {
    const old = await fullAddress(f.invite.link);
    const before = accessPanel(await f.openOwnerPanel());
    await before.address.click();
    await before.action('delete-link').click();
    const confirmation = page.getByTestId('modal').filter({ hasText: /удалить.*ссылку/i });
    await expect.poll(async () => await confirmation.isVisible() || !await before.url.isVisible()).toBe(true);
    if (await confirmation.isVisible()) await confirmation.getByRole('button', { name: /^удалить$/i }).click();
    await expect(before.url).toBeHidden();
    const settings = await linkSettings(page, f.name);
    const external = settings.form.getByLabel('Внешняя ссылка', { exact: true });
    await expect(external).not.toBeChecked();
    await test.step('1. Включить внешнюю ссылку.', async () => { await settings.tab('Внешняя ссылка').click(); await expect(external).toBeChecked(); });
    await test.step('2. Сохранить изменения.', async () => { await settings.save.click(); await afterLinkSave(page); });
    await test.step('3. В панели информации скопировать новый адрес.', async () => {
      const ui = accessPanel(await f.openOwnerPanel());
      const actual = await fullAddress(ui.url);
      await withLocalEditor(page, async local => {
        const paste = await local.copyFresh(async () => {
          await ui.address.click();
          await ui.action('copy-link').click();
        });
        // Ожидание 1: После шага 3 выдан новый полный адрес, отличный от отозванного.
        expect((await paste()) === actual).toBe(true);
        expect(actual !== old).toBe(true);
      });
    });
  });
});
