// Источник: Ввод ручных tests, строка 049cea73-8a68-4005-9102-c348da9bffc0
// Редакция: 5147d812e7daec49399ef9170103142689c374509a1fe016c794c7a6a200f5c5
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('RG-0193 Скопировать текст сообщения группы в редактор', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async peer => {
    const text = 'TEST_Копия_' + crypto.randomUUID();
    await sendGroupText(page, text);
    await expect(groupMessage(peer, text).row).toBeVisible();
    const msg = groupMessage(page, text);
    await expect(msg.editor).toHaveText('');
    await page.bringToFront();
    if (browser.browserType().name() === 'chromium')
      await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(page.url()).origin});
    await msg.row.getByTestId('message-bubble').click({button:'right'});
    await test.step('1. Выбрать «Копировать» в контекстном меню этого сообщения.', () => msg.menu.getByTestId('context-menu-item').and(page.locator('[data-option="copy"]')).click());
    await test.step('2. Вставить содержимое буфера в пустой редактор той же группы.', async () => {
      await msg.editor.press('ControlOrMeta+v');
      // Ожидание 1: После шага 2 в редакторе появился текст выбранного сообщения.
      await expect(msg.editor).toHaveText(text);
    });
    await msg.editor.fill('');
  });
});
