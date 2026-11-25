// Источник: Ввод ручных tests, строка a2849de3-2b82-4942-ab28-f62797aaf478
// Редакция: 30716972b2e831fabfed2c1fdad153c924a11a12e50f4410369e10be670339d7
import { expect, test } from '@playwright/test';
import { workspace } from '../fixtures/collaborative-documents/office-workspace';
import { openCard } from '../fixtures/collaborative-documents/collaborative-file';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/collaborative-file';

test('RG-0126 Открытие таблицы получателем', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'sheet', browser, async f => {
    await f.prepareDraft();
    await f.send();
    const incoming = f.receive();
    await test.step('1. Найти входящую карточку по записанному названию.', async () => {
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
    });
    const opened = await test.step('2. Нажать её.', () => openCard(f.guest!, incoming, f.filename, false));
    try {
      await test.step('3. Если появилось окно выбора режима, подтвердить открытие для просмотра.', () => opened.choose());
      const view = await test.step('4. Сверить название открытого файла с карточкой.', () => workspace(opened.editor(), f.filename, f.kind));
      await test.step('5. Посмотреть рабочую область.', async () => {
        // Ожидание 1: После шага 5 открыт файл с названием из чата. Видно табличный лист с ячейками.
        await expect(view.canvas).toBeVisible();
        const rectangle = await view.canvas.boundingBox();
        expect((rectangle?.width ?? 0) * (rectangle?.height ?? 0)).toBeGreaterThan(0);
      });
    } finally { await opened.close(); }
    await expect(incoming).toBeVisible();
  });
});
