// Источник: Ввод ручных tests, строка d5a2e491-518b-4be4-b5e8-8bd23e904786
// Редакция: 5ec60fdd809d4888b479e1dfda9594430924ae4606d5c6f9c6d13b4319cb7651
import { expect, test } from '@playwright/test';
import { groupSettings } from '../fixtures/group-notifications/group-management';
import { withInvitedGroup, accessPanel, extensionDigits } from '../fixtures/group-invitations/invited-group';
import { removeGroupExtension, extensionCounter } from '../fixtures/group-numbers/access-lifecycle';

test('RG-0185 Увидеть нулевой счётчик в настройках после удаления номера', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const panel = await f.openOwnerPanel();
    await extensionDigits(accessPanel(panel).digits);
    await removeGroupExtension(panel);
    await page.goto('/chats');
    const settings = await test.step('1. Открыть «Настройки группы».', () => groupSettings(page, f.name));
    await test.step('2. Посмотреть строку «Добавочный номер».', async () => {
      // Ожидание 1: После шага 2 напротив «Добавочный номер» указано 0.
      await expect(await extensionCounter(settings.form)).toHaveText('0');
    });
    await settings.cancel.click();
  });
});
