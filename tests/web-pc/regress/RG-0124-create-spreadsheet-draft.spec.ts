// Источник: Ввод ручных tests, строка bcb903dc-c06e-4a57-85d0-a044c88bac4a
// Редакция: 4ee10c21dbb7a8048cb9311aeb9e6dfd023998fc708a1b60907c33f0ee189456
import { expect, test } from '@playwright/test';
import { readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0124 Создание таблицы в черновике чата', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'sheet', undefined, async f => {
    await test.step('1. Ввести подготовленное название.', () => f.field.fill(f.name));
    await test.step('2. Нажать «Создать».', () => f.create());
    await test.step('3. Дождаться сообщения о завершении создания.', () => f.created());
    await test.step('4. Нажать «Закрыть».', async () => {
      await f.closeNotice();
      // Ожидание 1: После шага 4 у поля ввода показано превью таблицы с введённым названием.
      await expect(f.preview.getByText(f.filename, { exact: true })).toBeVisible();
    });
    await test.step('5. Осмотреть поле сообщения и конец истории этого чата.', async () => {
      // Ожидание 2: После шага 5 в истории чата сообщения с этим вложением ещё нет.
      await readHistory(f.chat);
      await expect(f.chat.history.getByTestId('message-bubble-wrapper').filter({ has: page.getByText(f.filename, { exact: true }) })).toHaveCount(0);
    });
  });
});
