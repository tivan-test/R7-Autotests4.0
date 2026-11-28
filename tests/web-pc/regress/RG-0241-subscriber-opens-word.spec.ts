// Источник: Ввод ручных tests, строка b453237e-fc01-4617-a6b7-d5dceb906952
// Редакция: 1a62791849e6b555feb4d98ad50f3eb2e863c9771599165616b21414b2815f1d
import { expect, test } from '@playwright/test';
import { wordEditor } from '../fixtures/chat-events/word-editor';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { withCollaborativeFile } from '../fixtures/chat-events/revisions/e79c3f102ba6a204/word-file';

test('RG-0241 Открытие документа получателем', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'doc', browser, async f => {
    await f.prepareDraft();
    await f.send();
    const incoming = await test.step('1. Найти входящую карточку по записанному названию.', async () => {
      const incoming = await f.receive();
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
      return incoming;
    });
    const opened = await test.step('2. Нажать её.', () => openCard(f.guest!, incoming, f.filename, false));
    try {
      await test.step('3. Если появилось окно выбора режима, подтвердить открытие для просмотра.', () => opened.choose());
      const view = await test.step('4. Сверить название открытого файла с карточкой.', () => wordEditor(opened.editor(), f.filename, testInfo));
      await test.step('5. Посмотреть рабочую область.', async () => {
        // Ожидание 1: После шага 5 открыт файл с названием из чата. Видно рабочую область текстового документа.
        await expect(view.canvas).toBeVisible();
        const rectangle = await view.canvas.boundingBox();
        expect((rectangle?.width ?? 0) * (rectangle?.height ?? 0)).toBeGreaterThan(0);
      });
    } finally { await opened.close(); }
    await expect(incoming).toBeVisible();
  });
});
