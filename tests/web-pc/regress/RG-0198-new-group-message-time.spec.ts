// Источник: Ввод ручных tests, строка 783886d0-d882-40a1-9daa-16db0e367f85
// Редакция: 476f10818784634d02deb105c80d753ecdf1a54656efbc643f62c75311d0d7fa
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';
import { groupTile, openGroup } from '../fixtures/conferences/group';

test('RG-0198 Время последнего сообщения на строке группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  test.setTimeout(110_000);
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await peer.goto('/contacts');
    const early = 'TEST_Раньше_' + crypto.randomUUID(), recent = 'TEST_Время_' + crypto.randomUUID();
    await sendGroupText(page, early);
    const sent = (text: string) => groupMessage(page, text).row.getByTestId('message-status-send-time').filter({ visible: true });
    const before = (await sent(early).innerText()).trim();
    expect(before).toMatch(/^\d{2}:\d{2}$/);
    const minute = await page.evaluate(() => Math.floor(Date.now()/60_000));
    await expect.poll(() => page.evaluate(() => Math.floor(Date.now()/60_000)), { timeout: 66_000, intervals: [500,1000] }).toBeGreaterThan(minute);
    await sendGroupText(page, recent);
    const time = (await sent(recent).innerText()).trim();
    expect(time).toMatch(/^\d{2}:\d{2}$/);
    expect(time).not.toBe(before);
    await peer.goto('/chats');
    await test.step('1. На П2 посмотреть время на строке этой группы в «Чатах».', async () => {
      const tile = groupTile(peer, name);
      // Ожидание 1: После шага 1 время на строке группы у П2 совпадает с записанным временем нового сообщения.
      await expect(tile).toBeVisible();
      await expect(tile).toContainText(recent);
      await expect(tile.getByTestId('last-message-time')).toBeVisible();
      await expect(tile.getByTestId('last-message-time')).toHaveText(time);
    });
  });
});
