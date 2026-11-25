// Источник: Ввод ручных tests, строка 260fb959-d888-495b-bbfb-a4e1dbd340c3
// Редакция: b5396ee9c72a1684112bbca0060dcbb9e5e4bbabc48f09548c437ea1ccff74fd
import { expect, test } from '@playwright/test';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { withTestCleanup } from '../fixtures/chat';
import { infoPanel, groupTile } from '../fixtures/conferences/group';
import { closedChannel } from '../fixtures/contact-cards/channel';

test('SM-0077 Отсутствие ссылки для вступления в закрытый канал', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async second => {
    const channel = closedChannel(page);
    await withTestCleanup({ page, testInfo, cleanup: () => channel.remove() }, async () => {
      await channel.create();
      await second.goto('/chats');
      await expect(groupTile(second, channel.name)).toBeVisible();
      const panel = await test.step('1. Открыть информационную панель канала.', () => infoPanel(page, channel.name));
      await test.step('2. Прокрутить её ниже списка вложений до области приглашения.', async () => {
        const management = panel.getByTestId('chat-info-panel-room-management');
        await management.scrollIntoViewIfNeeded();
        // Ожидание 1: После шага 2 в информационной панели этого канала отсутствует адрес для вступления по внешней ссылке.
        await expect(management).toBeInViewport();
        await expect(panel.getByTestId('chat-info-panel-access-link')).toHaveCount(0);
        await expect(panel.getByTestId('chat-info-panel-room-info')).toContainText(channel.name);
      });
    });
  });
});
