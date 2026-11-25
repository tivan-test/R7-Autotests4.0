// Источник: Ввод ручных tests, строка 308304f6-7dd5-4528-84c7-1e7f044b9f7c
// Редакция: c88660f2f60fd726581be0529ebdef38bb5c02412458086b0cc6944ffddc26af
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('RG-0195 Отменить закрепление выбранного сообщения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async peer => {
    const text = 'TEST_Закрепить_' + crypto.randomUUID();
    await sendGroupText(page, text);
    await expect(groupMessage(peer, text).row).toBeVisible();
    const msg = groupMessage(page, text);
    await msg.row.getByTestId('message-bubble').click({button:'right'});
    await msg.menu.getByTestId('context-menu-item').and(page.locator('[data-option="pin"]')).click();
    const modal = page.getByTestId('modal').filter({ hasText: 'Закрепить это сообщение для всех в группе?' });
    await expect(modal).toBeVisible();
    await test.step('1. Нажать «Отменить».', () => modal.getByRole('button', { name: /^отменить$/i }).click());
    await test.step('2. Снова открыть меню того же сообщения.', async () => {
      await msg.openMenu();
      // Ожидание 1: После шага 2 пункт «Закрепить» по-прежнему доступен, сообщение осталось незакреплённым.
      await expect(msg.option('Закрепить')).toBeVisible();
      await expect(msg.option('Закрепить')).toBeEnabled();
      await expect(msg.option('Открепить')).toBeHidden();
    });
  });
});
