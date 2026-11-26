// Источник: Ввод ручных tests, строка b6eebe86-ae67-4940-8361-2c8d6debdad3
// Редакция: e40c4ff4265ef45cf57e9ad9aadd47d4353772c281604606d813d456516a47f1
import { expect, test } from '@playwright/test';
import { readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withCollaborativeFile } from '../fixtures/chat-events/revisions/5b4a47ad249d13bc/word-file';

test('RG-0238 Создание документа в черновике чата', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'doc', undefined, async f => {
    await test.step('1. Ввести подготовленное название.', () => f.field.fill(f.name));
    await test.step('2. Нажать «Создать».', () => f.create());
    await test.step('3. Дождаться сообщения о завершении создания.', () => f.created());
    await test.step('4. Нажать «Закрыть».', async () => {
      await f.closeNotice();
      // Ожидание 1: После шага 4 у поля ввода показано превью текстового документа с введённым названием.
      await expect(f.preview.getByText(f.filename, { exact: true })).toBeVisible();
    });
    await test.step('5. Осмотреть поле сообщения и конец истории этого чата.', async () => {
      // Ожидание 2: После шага 5 в истории чата сообщения с этим вложением ещё нет.
      await readHistory(f.chat);
      await expect(f.chat.history.getByTestId('message-bubble-wrapper').filter({ hasText: f.filename })).toHaveCount(0);
    });
  });
});
