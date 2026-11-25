// Источник: Ввод ручных tests, строка dbc5595c-9fe0-4e18-aefe-16974dfea2ee
// Редакция: ede2aac4920548670c42dca0e56abcfe695d708ba19328d280a2c15c3dd7664f
import { expect, test } from '@playwright/test';
import { groupSettings } from '../fixtures/group-notifications/group-management';
import { withInvitedGroup, accessPanel, extensionDigits } from '../fixtures/group-invitations/invited-group';
import { extensionCounter } from '../fixtures/group-numbers/access-lifecycle';

test('RG-0187 Увидеть счётчик 1 после выдачи первого добавочного номера', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: false, extension: true }, async f => {
    const panel = await f.openOwnerPanel();
    await extensionDigits(accessPanel(panel).digits);
    await expect(accessPanel(panel).address).toHaveCount(0);
    await page.goto('/chats');
    const settings = await test.step('1. В «Настройки группы» проверить счётчик добавочных номеров.', async () => {
      const settings = await groupSettings(page, f.name);
      // Ожидание 1: После шага 1 счётчик равен 1.
      await expect(await extensionCounter(settings.form)).toHaveText('1');
      return settings;
    });
    await settings.cancel.click();
  });
});
