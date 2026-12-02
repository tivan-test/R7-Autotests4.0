// Источник: Ввод ручных tests, строка daade25b-32ca-4452-848f-9d6f844eba3f
// Редакция: 717efb8e44c1937104535f28dfd1d3036fb91814f123129eab3240d448d95d86
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { groupTile } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0110 Приглашённый участник открывает закрытую группу', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    await peer.goto('/chats');
    const tile = groupTile(peer, name);
    await test.step('1. Найти в списке группу по названию, которое записал П1.', async () => { await expect(tile.getByTestId('chat-name')).toHaveText(name); });
    await test.step('2. Нажать её строку.', async () => {
      await tile.click();
      // Ожидание 1: После шага 2 у П2 открыта переписка группы. Заголовок совпадает с названием, записанным П1.
      await expect(chatHeader(peer)).toHaveText(name);
      await expect(peer.getByTestId('messages-list')).toBeVisible();
    });
  });
});
