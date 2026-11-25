// Источник: Ввод ручных tests, строка 27bfe7be-3281-4af7-8bf2-4ed63322eb5c
// Редакция: 88f1b2f545fe43b0aa1966a6f5c3eff33b371c37a21abb124981d88496fb5d23
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('RG-0199 Открыть подтверждение удаления группового сообщения', {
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
      await test.step('1. Выбрать «Удалить» в меню этого сообщения.', async () => {
        const option=message.menu.getByTestId('context-menu-item').and(page.locator('[data-option="delete"]'));
        await expect(option).toHaveText('Удалить');
        await option.click();
        // Ожидание 1: После шага 1 открыто подтверждение удаления сообщения.
        await expect(modal).toBeVisible();
        await expect(modal.getByText('Вы уверены, что хотите удалить это сообщение?', { exact: true })).toBeVisible();
        await expect(modal.getByRole('button', { name: /^да$/i })).toBeEnabled();
      });
    });
  });
});
