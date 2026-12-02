// Источник: Ввод ручных tests, строка 8edab0e7-56c1-46d4-80a1-2f348df3588b
// Редакция: 2f3e90c5182fdeb3e448d6d2ae09813087efdc0b9050a185568f628ddfdbeca9
import { expect, test } from '@playwright/test';
import { openChannel, openThread, withPublishedChannel } from '../fixtures/channels/published-channel';

test('RG-0058 Проверить право подписчика на комментарий', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, true, 'TEST_Публикация', async (second, name, text) => {
    await openChannel(second, name);
    const drawer = await test.step('1. Открыть обсуждение публикации П1.', () => openThread(second, name, text));
    await test.step('2. Найти поле комментария.', async () => {
      const field = drawer.getByTestId('chat-keyboard-input');
      // Ожидание 1: После шага 2 в обсуждении существующей публикации П2 доступен ввод комментария.
      await expect(field).toBeVisible();
      await expect(field).toBeEditable();
    });
  });
});
