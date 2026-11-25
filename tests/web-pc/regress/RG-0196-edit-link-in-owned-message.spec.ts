// Источник: Ввод ручных tests, строка 08257a21-3233-453c-9ed1-ba93fcc742c4
// Редакция: 2ce9b0661925ee9c847b116d2f9cb93807c6d80a3534f91e8639be7d4d303ab6
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('RG-0196 Изменить адрес ссылки в групповом сообщении', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer) => {
    const address = new URL('/contacts', page.url()).href;
    const text = 'TEST_Ссылка_' + crypto.randomUUID() + ' ' + address;
    await sendGroupText(page, text);
    const replacement = new URL('/chats', page.url()).href;
    const updated = text.replace(address, replacement);
    const msg = groupMessage(page, text);
    await expect(groupMessage(peer, text).row).toBeVisible();
    await msg.openMenu();
    await test.step('1. Выбрать «Редактировать» в меню своего сообщения.', () => msg.option('Редактировать').click());
    await test.step('2. Заменить ссылку на адрес раздела «Чаты» того же стенда.', async () => {
      await expect(msg.editor).toHaveText(text);
      await msg.editor.fill(updated);
    });
    await test.step('3. Отправить правку.', () => msg.editor.press('Enter'));
    await test.step('4. П2 посмотреть отредактированное сообщение.', async () => {
      const row = groupMessage(peer, updated).row;
      // Ожидание 1: После шага 4 ссылка в сообщении ведёт на новый адрес раздела «Чаты».
      await expect(row.getByRole('link', { name: replacement, exact: true })).toHaveAttribute('href', replacement);
      await expect(groupMessage(peer, text).row).toHaveCount(0);
    });
  });
});
