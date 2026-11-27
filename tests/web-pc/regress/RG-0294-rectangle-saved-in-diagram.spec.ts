// Источник: Ввод ручных tests, строка 73c81fb2-939e-4f3e-9ae8-f26d1c28418e
// Редакция: 01540ed89010910985360836b835a25078fe68f66711eeacc3951d284cdb03d6
import { expect, test } from '@playwright/test';
import { withFile } from '../fixtures/shared-files/revisions/55cc9b5c2965f744/file';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { diagramEditor, drawingSnapshot } from '../fixtures/shared-files/drawing-workspace';

test('RG-0294 Правка схемы от П2 видна П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withFile(page,testInfo,'diagram',browser,async f => {
    await f.prepareDraft(); const sent=await f.send(), entry=await openCard(f.guest!,await f.receive(),f.filename,true);
    try {
      await entry.choose();
      const editor=entry.editor(), diagram=await diagramEditor(editor, f.filename, testInfo);
      const before = await drawingSnapshot(diagram.frame);
      const initialIds = new Set(before.vertices);
      expect(before.rectangles.some(shape => shape.label === 'TEST_Фигура')).toBe(false);
      let newId = '';
      await test.step('1. На П2 добавить на полотно прямоугольник с подписью TEST_Фигура.', async () => {
        // Техдолг: .geSidebarContainer; проверен: уникален и работает; палитра основного редактора draw.io.
        const palette = diagram.frame.locator('.geSidebarContainer');
        const label = /^(прямоугольник|rectangle)$/i;
        const rect = palette.getByLabel(label).or(palette.getByTitle(label)).filter({ visible: true });
        await expect(rect).toBeVisible();
        await rect.dragTo(diagram.canvas, { targetPosition:{ x:150,y:150 } });
        const added = async () => (await drawingSnapshot(diagram.frame)).rectangles.filter(shape => !initialIds.has(shape.id));
        await expect.poll(async () => (await added()).length).toBe(1);
        const shape = (await added())[0];
        newId = shape.id;
        await diagram.canvas.dblclick({ position: { x: shape.x, y: shape.y } });
        await editor.keyboard.insertText('TEST_Фигура');
        await editor.keyboard.press('ControlOrMeta+Enter');
        await expect.poll(async () => (await added()).map(item => [item.id, item.label])).toEqual([[newId, 'TEST_Фигура']]);
      });
      await test.step('2. Сохранить изменение штатным способом или дождаться отметки автосохранения.', () => editor.keyboard.press('ControlOrMeta+s'));
      const reopened=await test.step('3. На П1 заново открыть этот же файл из исходящего сообщения.', () => openCard(page,sent,f.filename,false));
      try {
        await reopened.choose();
        await test.step('4. Проверить изменённое место.', async () => {
          // Ожидание 1: После шага 4 на схеме виден созданный П2 прямоугольник с подписью TEST_Фигура.
          const reader = await diagramEditor(reopened.editor(), f.filename, testInfo);
          await expect.poll(async () => (await drawingSnapshot(reader.frame)).rectangles.filter(shape => !initialIds.has(shape.id))
            .map(shape => [shape.id, shape.label])).toEqual([[newId, 'TEST_Фигура']]);
        });
      } finally { await reopened.close(); }
    } finally { await entry.close(); }
  });
});
