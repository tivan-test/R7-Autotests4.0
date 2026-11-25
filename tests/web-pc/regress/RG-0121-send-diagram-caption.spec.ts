// Источник: Ввод ручных tests, строка 7be83aad-048e-4cdf-ae29-c78884d7941e
// Редакция: 577de636ee8e6264b5aadd3ac0d4c775d1b6a02d1bfede2bbc03ecaadcd75cff
import { expect, test } from '@playwright/test';
import { withFile } from '../fixtures/shared-files/file';

test('RG-0121 Отправка схемы из черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFile(page, testInfo, 'diagram', undefined, async f => {
    await f.prepareDraft();
    await test.step('1. Добавить в поле сообщения подпись TEST_Отправка.', () => f.chat.input.fill('TEST_Отправка'));
    const row = await test.step('2. Нажать кнопку отправки сообщения в этом чате.', async () => {
      const own = await f.send();
      // Ожидание 1: После шага 2 превью вложения исчезло из поля ввода.
      await expect(f.preview).toHaveCount(0);
      return own;
    });
    await test.step('3. Посмотреть последнее исходящее сообщение.', async () => {
      // Ожидание 2: После шага 3 в истории П1 появилась одна исходящая карточка схемы с подготовленным названием и подписью TEST_Отправка.
      await expect(row.getByText(f.filename, { exact: true })).toBeVisible();
      await expect(row.getByTestId('message-text')).toHaveText('TEST_Отправка');
      await expect(row).toHaveClass(/\boutgoing__/);
    });
  });
});
