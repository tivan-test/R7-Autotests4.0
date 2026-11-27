// Источник: Ввод ручных tests, строка 81a02c8f-edb8-4dc3-a39c-3b55a0389c3f
// Редакция: 946ab14e14b5eabe1ac6cbd1ae41b3304a07035b7f154e92e9f271baa27de426
import { expect, test } from '@playwright/test';
import { cardTitle } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { withCollaborativeFile } from '../fixtures/chat-events/revisions/e79c3f102ba6a204/word-file';

test('RG-0240 Получение документа в чате П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'doc', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = await test.step('1. Найти последнее входящее вложение от П1 с записанным названием.', async () => {
      const incoming = await f.receive();
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
      return incoming;
    });
    await test.step('2. Сверить имя и тип карточки с исходящим сообщением П1.', async () => {
      // Ожидание 1: После шага 2 у П2 видно входящее сообщение от П1 с тем же названием и карточкой текстового документа.
      const outgoingTitle = await cardTitle(sent, f.filename, 'doc');
      const incomingTitle = await cardTitle(incoming, f.filename, 'doc');
      expect(incomingTitle).toBe(outgoingTitle);
    });
  });
});
