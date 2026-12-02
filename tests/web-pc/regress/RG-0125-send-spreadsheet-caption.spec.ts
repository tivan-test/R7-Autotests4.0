// Источник: Ввод ручных tests, строка e7e85119-8cac-4e66-8bdf-ce0350885085
// Редакция: 94d4d626d94f5a8c61e4f8dd8d4cad04da556c80dccb0fb53c00bd8bb49aa73d
import { expect, test } from '@playwright/test';
import { attachmentTray, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { cardTitle, expectOfficeCaption } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0125 Отправка таблицы из черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'sheet', undefined, async f => {
    await f.prepareDraft();
    await test.step('1. Добавить в поле сообщения подпись TEST_Отправка.', () => f.fillCaption('TEST_Отправка'));
    const row = await test.step('2. Нажать кнопку отправки сообщения в этом чате.', async () => {
      const own = await f.send();
      // Ожидание 1: После шага 2 превью вложения исчезло из поля ввода.
      await expect(attachmentTray(f.chat)).toBeEmpty();
      return own;
    });
    await test.step('3. Посмотреть последнее исходящее сообщение.', async () => {
      // Ожидание 2: После шага 3 в истории П1 появилась одна исходящая карточка таблицы с подготовленным названием и подписью TEST_Отправка.
      await readHistory(f.chat);
      expect(await f.outgoingCardIds()).toEqual([await row.getAttribute('id')]);
      await cardTitle(row, f.filename, f.kind);
      await expectOfficeCaption(row, 'TEST_Отправка');
      await expect(row).toHaveClass(/\boutgoing__/);
    });
  });
});
