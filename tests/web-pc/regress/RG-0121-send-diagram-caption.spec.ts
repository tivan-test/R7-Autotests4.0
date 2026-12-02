// Источник: Ввод ручных tests, строка 7be83aad-048e-4cdf-ae29-c78884d7941e
// Редакция: 577de636ee8e6264b5aadd3ac0d4c775d1b6a02d1bfede2bbc03ecaadcd75cff
import { expect, test } from '@playwright/test';
import { expectOfficeCaption } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { attachmentTray } from '../fixtures/chat-dialogs/empty-draft';
import { expectDiagramCard } from '../fixtures/shared-files/diagram-card';
import { withFile } from '../fixtures/shared-files/revisions/55cc9b5c2965f744/file';

test('RG-0121 Отправка схемы из черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withFile(page, testInfo, 'diagram', undefined, async f => {
    await f.prepareDraft();
    await test.step('1. Добавить в поле сообщения подпись TEST_Отправка.', () => f.fillCaption('TEST_Отправка'));
    const row = await test.step('2. Нажать кнопку отправки сообщения в этом чате.', async () => {
      const own = await f.send();
      // Ожидание 1: После шага 2 превью вложения исчезло из поля ввода.
      await expect(attachmentTray(f.chat)).toBeEmpty();
      return own;
    });
    await test.step('3. Посмотреть последнее исходящее сообщение.', async () => {
      // Ожидание 2: После шага 3 в истории П1 появилась одна исходящая карточка схемы с подготовленным названием и подписью TEST_Отправка.
      const id = await row.getAttribute('id');
      await expect.poll(f.outgoingCardIds).toEqual([id]);
      await expectDiagramCard(row, f.filename);
      await expectOfficeCaption(row, 'TEST_Отправка');
      await expect(row).toHaveClass(/\boutgoing__/);
    });
  });
});
