// Источник: Ввод ручных tests, строка 5ef49e35-c3cc-4f0e-82e1-49ab4d523dd4
// Редакция: 74c901a5f8fe85d4b8565b183835e443a1e235715c780034d84833ee4a3e827f
import { expect, test } from '@playwright/test';
import { groupTile, openGroup } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withTestGroup, groupSettings } from '../fixtures/group-notifications/group-management';

test('RG-0103 Увидеть у П2 прежнее название группы после отмены правки владельцем', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const s = await groupSettings(page, name);
    const originalDescription = await s.description.inputValue();
    const edit = 'TEST_Отмена_' + crypto.randomUUID();
    await s.field.fill(edit);
    await s.description.fill(originalDescription + '_черновик');
    await s.cancel.click();
    await expect(s.form).toBeHidden();
    await peer.goto('/chats');
    await test.step('1. На П2 открыть группу из «Чатов».', () => openGroup(peer, name));
    await test.step('2. Посмотреть название в заголовке.', async () => {
      // Ожидание 1: После шага 2 у П2 по-прежнему показано исходное название.
      await expect(chatHeader(peer)).toHaveText(name);
      await expect(groupTile(peer, edit)).toHaveCount(0);
    });
  });
});
