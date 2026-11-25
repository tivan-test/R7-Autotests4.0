// Источник: Ввод ручных tests, строка 524bd3cc-f2b7-4195-a0bc-8676e7dddea2
// Редакция: 967386d886a2e378c291a1841c6ab30bf5716e8bf7a8867c1502a6209ef89930
import { expect, test } from '@playwright/test';
import { openChannel, postBubble, withPublishedChannel } from '../fixtures/channels/published-channel';
import { visiblePayload } from '../fixtures/channels/visible-message-payload';

test('SM-0075 Публикация владельца в ленте канала у подписчика', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, true, 'TEST_Выпуск', async (second, name, text) => {
    await test.step('1. На П2 открыть «Чаты».', async () => {
      await second.getByTestId('sidebar-chats-link').click();
      await expect(second.getByTestId('chats-list')).toBeVisible();
    });
    await test.step('2. Выбрать канал с тем же названием.', () => openChannel(second, name));
    await test.step('3. Найти опубликованный текст в ленте канала.', async () => {
      const post = postBubble(second, text);
      // Ожидание 1: После шага 3 в ленте канала у П2 видна публикация П1 с текстом TEST_Выпуск.
      await expect(post.getByTestId('message-text')).toBeVisible();
      await expect.poll(() => visiblePayload(post.getByTestId('message-text'), text)).toBe(true);
    });
  });
});
