// Источник: Ввод ручных tests, строка 553aeb02-9bb2-40f3-b68c-2a757799b4ac
// Редакция: fc3057a9ce496b5818fa55f83e5bf0573b5279a2de4a95b3592dd8fc6149023a
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, extensionDigits, fullAddress } from '../fixtures/group-invitations/invitation-checks';

test('RG-0166 Удалить выделенный добавочный номер в панели группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const ui = accessPanel(await f.openOwnerPanel());
    const saved = await fullAddress(ui.url);
    await extensionDigits(ui.digits);
    await ui.number.click();
    await test.step('1. В меню добавочного номера выбрать «Удалить доб. Номер».', () => ui.action('REMOVE_EXT_NUMBER').click());
    await test.step('2. Если появится подтверждение, подтвердить удаление только этого номера.', async () => {
      const confirm = page.getByTestId('modal').filter({ hasText: /удалить.*(?:доб\.|добавочный) номер/i });
      await expect.poll(async () => await confirm.isVisible() || !(await ui.number.count())).toBe(true);
      if (await confirm.isVisible()) await confirm.getByRole('button', { name: /^(да|удалить)$/i }).click();
      await expect(ui.number).toHaveCount(0);
    });
    await test.step('3. Повторно открыть панель информации группы.', async () => {
      const reopened = accessPanel(await f.openOwnerPanel());
      // Ожидание 1: После шага 3 выделенный добавочный номер больше не отображается.
      await expect(reopened.address).toBeVisible();
      expect(await fullAddress(reopened.url) === saved).toBe(true);
      await expect(reopened.number).toHaveCount(0);
    });
  });
});
