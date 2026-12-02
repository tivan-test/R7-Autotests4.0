// Источник: Ввод ручных tests, строка 86c73cbc-b81e-4a44-bb9c-2e21dfdf9883
// Редакция: 63e7a1c60bad5b61b6faf04164c734fd35e0e0ea0898a0cced7a75e50560f360
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('RG-0201 Открыть подтверждение закрепления для всех', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async peer => {
    const text = 'TEST_' + crypto.randomUUID();
    await sendGroupText(page, text);
    await expect(groupMessage(peer,text).row).toBeVisible();
    const message = groupMessage(page, text);
    await message.row.getByTestId('message-bubble').click({button:'right'});
    const modal = page.getByTestId('modal').filter({ visible: true });
    await expect(modal).toBeHidden();
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (await modal.isVisible()) await modal.getByRole('button', { name: /^отменить$/i }).click();
      await expect(modal).toBeHidden();
    } }, async () => {
      await test.step('1. Выбрать «Закрепить» в контекстном меню этого сообщения.', async () => {
        const option=message.menu.getByTestId('context-menu-item').and(page.locator('[data-option="pin"]'));
        await expect(option).toHaveText('Закрепить');
        await option.click();
        // Ожидание 1: После шага 1 открыто «Закрепление сообщения» с вопросом о закреплении для всех в группе и параметром «Уведомить всех участников».
        await expect(modal).toBeVisible();
        await expect(modal.getByTestId('modal-header')).toHaveText('Закрепление сообщения');
        await expect(modal.getByTestId('modal-header')).toBeVisible();
        await expect(modal.getByText('Закрепить это сообщение для всех в группе?', { exact: true })).toBeVisible();
        await expect(modal.getByTestId('checkbox-label')).toHaveText('Уведомить всех участников');
        await expect(modal.getByTestId('checkbox-wrapper')).toBeVisible();
      });
    });
  });
});
