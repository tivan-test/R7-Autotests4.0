// Источник: Ввод ручных tests, строка 66ff5963-bc7c-4d8f-aa95-8f0f3ff4b10b
// Редакция: 346d51252b1e356cd11b1dbcb9a96f5b7621e75ae7b2f569a4a51106b16d3e0f
import { expect, test } from '@playwright/test';
import { cardTitle } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0130 Получение таблицы в чате П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'sheet', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = await test.step('1. Найти последнее входящее вложение от П1 с записанным названием.', async () => {
      const incoming = await f.receive();
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
      return incoming;
    });
    await test.step('2. Сверить имя и тип карточки с исходящим сообщением П1.', async () => {
      // Ожидание 1: После шага 2 у П2 видно входящее сообщение от П1 с тем же названием и карточкой таблицы.
      await expect(incoming).toHaveAttribute('data-option', 'r7-document');
      const outgoingTitle = await cardTitle(sent, f.filename, f.kind);
      const incomingTitle = await cardTitle(incoming, f.filename, f.kind);
      expect(incomingTitle).toBe(outgoingTitle);
      expect(incomingTitle.endsWith('.xlsx')).toBe(true);
    });
  });
});
