// Источник: Ввод ручных tests, строка 21c0cdff-926c-4b37-b050-143ab5b6a7b3
// Редакция: 295adb2152fd25d4a36ff19cc790bb7327b011b6d1e8af37344fd7f75b8c5752
import { visiblePayload } from '../fixtures/channels/visible-message-payload';
import { expect, test } from '@playwright/test';
import { withPublicPoint, sameLandmark } from '../fixtures/chat-map/public-map-point';

test('RG-0230 Отправить карточку выбранной точки из личного чата', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withPublicPoint(page, testInfo, async f => {
    await test.step('1. Нажать «Отправить».', async () => {
      await f.send();
      // Ожидание 1: После шага 1 окно выбора точки закрылось.
      await expect(f.modal).toBeHidden();
    });
    await test.step('2. Посмотреть последнее исходящее сообщение П1.', async () => {
      const row = await f.identify();
      // Ожидание 2: После шага 2 в чате появилась одна исходящая карточка с картой и тем же адресом, который П1 записал перед отправкой.
      await expect.poll(() => visiblePayload(row.getByTestId('message-text'), f.address)).toBe(true);
      expect(sameLandmark((await row.getByTestId('location-message-map').getAttribute('href'))!)).toBe(true);
      await expect(row.getByTestId('location-message-map').getByRole('img')).toBeVisible();
    });
  });
});
