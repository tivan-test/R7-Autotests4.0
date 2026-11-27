// Источник: Ввод ручных tests, строка af8ef833-5dc0-4084-b441-9089dca32888
// Редакция: 3715a7b4bb625a253065f8c8835670ebc361de5b416dd1efc587f29ebb116ff4
import { expect, test } from '@playwright/test';
import { workspace } from '../fixtures/collaborative-documents/revisions/90f2cfeac29c0885/office-workspace';
import { cardTitle } from '../fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0133 Открытие презентации получателем', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'slides', browser, async f => {
    await f.prepareDraft();
    await f.send();
    const incoming = await test.step('1. Найти входящую карточку по записанному названию.', async () => {
      const incoming = await f.receive();
      await expect(incoming).toHaveClass(/\bincoming__/);
      await cardTitle(incoming, f.filename, f.kind);
      return incoming;
    });
    const opened = await test.step('2. Нажать её.', () => openCard(f.guest!, incoming, f.filename, false));
    try {
      await test.step('3. Если появилось окно выбора режима, подтвердить открытие для просмотра.', () => opened.choose());
      const view = await test.step('4. Сверить название открытого файла с карточкой.', () => workspace(opened.editor(), f.filename, f.kind, testInfo));
      await test.step('5. Посмотреть рабочую область.', async () => {
        // Ожидание 1: После шага 5 открыт файл с названием из чата. Видно область слайдов.
        expect(new URL(view.frame.url()).pathname).toMatch(/\/apps\/presentationeditor\/(?:main|mobile)\/index\.html$/i);
        await expect(view.canvas).toBeVisible();
        const rectangle = await view.canvas.boundingBox();
        expect((rectangle?.width ?? 0) * (rectangle?.height ?? 0)).toBeGreaterThan(0);
      });
    } finally { await opened.close(); }
    await expect(incoming).toBeVisible();
  });
});
