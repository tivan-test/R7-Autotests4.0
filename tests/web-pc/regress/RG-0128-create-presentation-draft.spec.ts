// Источник: Ввод ручных tests, строка 5e01f1a0-f002-4696-94b4-514e573f89cc
// Редакция: 090618aaac400dfd05fceb58b01a9e02989965e4d1ad527233992e45dad4af4e
import { expect, test } from '@playwright/test';
import { readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0128 Создание презентации в черновике чата', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'slides', undefined, async f => {
    await test.step('1. Ввести подготовленное название.', () => f.field.fill(f.name));
    await test.step('2. Нажать «Создать».', () => f.create());
    await test.step('3. Дождаться сообщения о завершении создания.', () => f.created());
    await test.step('4. Нажать «Закрыть».', async () => {
      await f.closeNotice();
      // Ожидание 1: После шага 4 у поля ввода показано превью презентации с введённым названием.
      await expect(f.preview.getByText(f.filename, { exact: true })).toBeVisible();
    });
    await test.step('5. Осмотреть поле сообщения и конец истории этого чата.', async () => {
      // Ожидание 2: После шага 5 в истории чата сообщения с этим вложением ещё нет.
      await readHistory(f.chat);
      await expect(f.chat.history.getByTestId('message-bubble-wrapper').filter({ has: page.getByText(f.filename, { exact: true }) })).toHaveCount(0);
    });
  });
});
