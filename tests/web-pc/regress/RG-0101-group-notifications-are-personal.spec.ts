// Источник: Ввод ручных tests, строка 59a2bcb8-5068-423a-865e-c98f6348895b
// Редакция: db94db5cdfa5eeee4e8bf7f1b0ba6623d694de9f828013bb2c1e3dd7f894876b
import { expect, test } from '@playwright/test';
import { openGroup } from '../fixtures/conferences/group';
import { withTestCleanup } from '../fixtures/chat';
import { withTestGroup, groupNotifications } from '../fixtures/group-notifications/group-management';

test('RG-0101 Проверить, что у П1 уведомления остались включены', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const owner = await groupNotifications(page, name);
    const member = await groupNotifications(peer, name);
    await expect(owner.control).toBeChecked();
    await expect(member.control).toBeChecked();
    await withTestCleanup({ page: peer, testInfo, cleanup: async () => {
      if (!(await member.control.isChecked())) await member.toggle.click();
      await expect(member.control).toBeChecked();
    } }, async () => {
      await member.toggle.click();
      await expect(member.control).not.toBeChecked();
      await page.goto('/chats');
      await test.step('1. На П1 открыть ту же группу.', () => openGroup(page, name));
      await test.step('2. Посмотреть «Получать уведомления».', async () => {
        const reopened = await groupNotifications(page, name);
        // Ожидание 1: После шага 2 у П1 этот переключатель по-прежнему включён.
        await expect(reopened.control).toBeChecked();
      });
    });
  });
});
