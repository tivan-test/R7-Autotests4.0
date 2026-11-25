// Источник: Ввод ручных tests, строка 43dd1cb4-6d68-4eec-863b-ffc355eb5de1
// Редакция: 491ddc546538b48253168cb398dfc0a43b43d3390ab4f07e6a89b290d96f8441
import { expect, test } from '@playwright/test';
import { withFile } from '../fixtures/shared-files/file';

test('RG-0120 Создание схемы в черновике чата', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFile(page, testInfo, 'diagram', undefined, async f => {
    await test.step('1. Ввести подготовленное название.', () => f.field.fill(f.name));
    await test.step('2. Нажать «Создать».', () => f.create());
    await test.step('3. Дождаться сообщения о завершении создания.', () => f.created());
    await test.step('4. Нажать «Закрыть».', async () => {
      await f.closeNotice();
      // Ожидание 1: После шага 4 у поля ввода показано превью схемы с введённым названием.
      await expect(f.preview.getByText(f.filename, { exact: true })).toBeVisible();
    });
    await test.step('5. Осмотреть поле сообщения и конец истории этого чата.', async () => {
      // Ожидание 2: После шага 5 в истории чата сообщения с этим вложением ещё нет.
      await expect(f.chat.history).toBeVisible();
      await expect(f.chat.history.getByTestId('message-bubble-wrapper').filter({ hasText: f.filename })).toHaveCount(0);
    });
  });
});
