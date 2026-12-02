// Источник: Ввод ручных tests, строка be90687c-e331-4e4e-89de-a42d6758f2c8
// Редакция: f2a0c78fcf3d26991e4f0dfc9eea819845582f628bc2bb44080382c00d1456fc
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';
import { observeOwnSends } from '../fixtures/chat-map/confirmed-message';

test('RG-0194 Отменить удаление и увидеть своё сообщение в истории П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  const confirmedSend = observeOwnSends(page);
  await withTestGroup(browser, page, testInfo, async () => {
    const text = 'TEST_Сохранить_' + crypto.randomUUID();
    let messageId = '';
    await confirmedSend(() => sendGroupText(page, text), id => { messageId = id; });
    const msg = groupMessage(page, text);
    await expect(msg.row).toHaveAttribute('id', messageId);
    await msg.row.getByTestId('message-bubble').click({button:'right'});
    await msg.menu.getByTestId('context-menu-item').and(page.locator('[data-option="delete"]')).click();
    const modal = page.getByTestId('modal').filter({ has: page.getByTestId('modal-header').filter({ hasText: /удален|удалить/i }) });
    await expect(modal).toBeVisible();
    await test.step('1. Нажать «Отменить».', async () => {
      await modal.getByRole('button', { name: /^отменить$/i }).click();
      // Ожидание 1: После шага 1 сообщение по-прежнему отображается у П1.
      await expect(modal).toBeHidden();
      await expect(msg.content).toBeVisible();
      await msg.assertText();
    });
  });
});
