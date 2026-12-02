// Источник: Ввод ручных tests, строка e3fd55b0-5911-41c8-9b17-4265721dca91
// Редакция: 4ea41be6398f2daaf96116e8da56baa13558b8ed3def34f9ba0bf50310c4ebe1
import { expect, test } from '@playwright/test';
import { attachmentTray, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { cardTitle, expectOfficeCaption } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0129 Отправка презентации из черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'slides', undefined, async f => {
    await f.prepareDraft();
    await test.step('1. Добавить в поле сообщения подпись TEST_Отправка.', () => f.fillCaption('TEST_Отправка'));
    const row = await test.step('2. Нажать кнопку отправки сообщения в этом чате.', async () => {
      const own = await f.send();
      // Ожидание 1: После шага 2 превью вложения исчезло из поля ввода.
      await expect(attachmentTray(f.chat)).toBeEmpty();
      return own;
    });
    await test.step('3. Посмотреть последнее исходящее сообщение.', async () => {
      // Ожидание 2: После шага 3 в истории П1 появилась одна исходящая карточка презентации с подготовленным названием и подписью TEST_Отправка.
      await readHistory(f.chat);
      expect(await f.outgoingCardIds()).toEqual([await row.getAttribute('id')]);
      await cardTitle(row, f.filename, f.kind);
      await expectOfficeCaption(row, 'TEST_Отправка');
      await expect(row).toHaveClass(/\boutgoing__/);
    });
  });
});
