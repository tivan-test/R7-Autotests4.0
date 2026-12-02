// Источник: Ввод ручных tests, строка 9e62f4e4-15c1-4539-946e-e56895350e5d
// Редакция: e41f7c47f5e83a47559cfe486032f70cfd54be202dc9dc86ef75549f337151fc
import { expect, test } from '@playwright/test';
import { groupTile, openGroup } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withTestCleanup } from '../fixtures/chat';
import { withTestGroup, groupSettings } from '../fixtures/group-notifications/group-management';

test('RG-0099 Новое название группы появляется у участника', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await expect(groupTile(peer, name)).toBeVisible();
    const fresh = 'TEST_Новое_' + crypto.randomUUID();
    await expect(groupTile(page, fresh)).toHaveCount(0);
    const settings = await groupSettings(page, name);
    await settings.field.fill(fresh);
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      await page.goto('/chats');
      const renamed = groupTile(page, fresh);
      const original = groupTile(page, name);
      await expect(renamed.or(original)).toBeVisible();
      if (await renamed.isVisible()) {
        const restore = await groupSettings(page, fresh);
        await restore.field.fill(name);
        await restore.save.click();
        await expect(groupTile(page, name)).toBeVisible();
      }
    } }, async () => {
      await settings.save.click();
      await expect(settings.form).toBeHidden();
      await test.step('1. На П2 открыть «Чаты».', () => peer.getByTestId('sidebar-chats-link').click());
      await test.step('2. Посмотреть, осталось ли старое название отдельной строкой.', async () => { await expect(groupTile(peer, name)).toHaveCount(0); });
      await test.step('3. Открыть группу по новому названию.', async () => {
        await openGroup(peer, fresh);
        // Ожидание 1: После шага 3 на П2 заголовок открытой группы совпадает с новым названием, а отдельная строка со старым названием отсутствует в списке.
        await expect(chatHeader(peer)).toHaveText(fresh);
        await expect(groupTile(peer, name)).toHaveCount(0);
      });
    });
  });
});
