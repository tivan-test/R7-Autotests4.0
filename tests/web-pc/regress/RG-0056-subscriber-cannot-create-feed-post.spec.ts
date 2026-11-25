// Источник: Ввод ручных tests, строка 5d235d07-1b1b-4cef-bc4b-cd34006518c8
// Редакция: 82da19a340429e7172137e89556db25c540d990c5a6c2e368278440352a48691
import { expect, test } from '@playwright/test';
import { openChannel, postBubble, withPublishedChannel } from '../fixtures/channels/published-channel';

test('RG-0056 Проверить право подписчика на публикацию', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, true, 'TEST_Публикация', async (second, name, text) => {
    await test.step('1. На П2 открыть канал.', () => openChannel(second, name));
    await test.step('2. Проверить, доступна ли отправка новой самостоятельной публикации в общую ленту.', async () => {
      const post = postBubble(second, text);
      await expect(post).toBeVisible();
      // Ожидание 1: После шага 2 обычный участник П2 не может создать новую публикацию в ленте канала.
      const field = second.getByTestId('chat-main').getByTestId('chat-keyboard-input');
      await expect.poll(async () => !(await field.isVisible()) || !(await field.isEditable())).toBe(true);
      await expect(post.getByTestId('message-thread')).toBeVisible();
    });
  });
});
