// Источник: Ввод ручных tests, строка 17d321c7-3dab-4e8e-bf1e-ff5e040aae22
// Редакция: 7adbb27aa81c246db29588ff406e817a244bc83759467380ef271664ea5c2b73
import { expect, test } from '@playwright/test';
import { diagramEditor } from '../fixtures/shared-files/drawing-workspace';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { withFile } from '../fixtures/shared-files/revisions/55cc9b5c2965f744/file';

test('RG-0122 Открытие схемы получателем', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withFile(page, testInfo, 'diagram', browser, async f => {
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
      const view = await test.step('4. Сверить название открытого файла с карточкой.', () => diagramEditor(opened.editor(), f.filename, testInfo));
      await test.step('5. Посмотреть рабочую область.', async () => {
        // Ожидание 1: После шага 5 открыт файл с названием из чата. Видно полотно схемы.
        await expect(view.canvas).toBeVisible();
        const rectangle = await view.canvas.boundingBox();
        expect((rectangle?.width ?? 0) * (rectangle?.height ?? 0)).toBeGreaterThan(0);
      });
    } finally { await opened.close(); }
    await expect(incoming).toBeVisible();
  });
});
