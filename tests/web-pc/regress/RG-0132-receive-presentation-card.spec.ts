// Источник: Ввод ручных tests, строка 2f1da9b3-b906-4c8f-8096-06719957b150
// Редакция: 23b86cc87165392987da4f0c76c5f7dd444ac5a6d876d389e49fa0d9be60c97e
import { expect, test } from '@playwright/test';
import { cardTitle } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0132 Получение презентации в чате П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'slides', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = await test.step('1. Найти последнее входящее вложение от П1 с записанным названием.', async () => {
      const incoming = await f.receive();
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
      return incoming;
    });
    await test.step('2. Сверить имя и тип карточки с исходящим сообщением П1.', async () => {
      // Ожидание 1: После шага 2 у П2 видно входящее сообщение от П1 с тем же названием и карточкой презентации.
      await expect(incoming).toHaveAttribute('data-option', 'r7-document');
      const outgoingTitle = await cardTitle(sent, f.filename, f.kind);
      const incomingTitle = await cardTitle(incoming, f.filename, f.kind);
      expect(incomingTitle).toBe(outgoingTitle);
      expect(incomingTitle.endsWith('.pptx')).toBe(true);
    });
  });
});
