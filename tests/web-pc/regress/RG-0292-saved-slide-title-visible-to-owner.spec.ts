// Источник: Ввод ручных tests, строка 9c19dcc8-a522-44a0-8bd5-9c0fc2039c59
// Редакция: 9428ae430e1077ed66e75ad315438802f9efaf6b7fed6fb7d26af307f7a9f424
import { expect, test } from '@playwright/test';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { workspace } from '../fixtures/collaborative-documents/revisions/90f2cfeac29c0885/office-workspace';
import { selectedSlideText,slidePosition } from '../fixtures/shared-files/revisions/49c8294f839c3253/diagram-editor';

test('RG-0292 Правка презентации от П2 видна П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'slides', browser, async f => {
    await f.prepareDraft();
    const sent=await f.send(), entry=await openCard(f.guest!,await f.receive(),f.filename,true);
    try {
      await entry.choose();
      const editor=entry.editor(), view=await workspace(editor,f.filename,'slides', testInfo);
      const before=await slidePosition(view.frame);
      await test.step('1. На П2 добавить слайд с заголовком TEST_Слайд.', async () => {
        await view.canvas.click();
        await editor.keyboard.press('Escape'); await editor.keyboard.press('End'); await editor.keyboard.press('ControlOrMeta+m');
        await expect.poll(() => slidePosition(view.frame)).toEqual({active:before.total+1,total:before.total+1});
        await editor.keyboard.press('Tab'); await editor.keyboard.press('Enter');
        await editor.keyboard.insertText('TEST_Слайд');
      });
      await test.step('2. Сохранить изменение штатным способом или дождаться отметки автосохранения.', async () => { await editor.keyboard.press('ControlOrMeta+s'); expect(await selectedSlideText(view.frame)).toBe('TEST_Слайд'); });
      const reopened=await test.step('3. На П1 заново открыть этот же файл из исходящего сообщения.', () => openCard(page,sent,f.filename,false));
      try {
        await reopened.choose();
        await test.step('4. Проверить изменённое место.', async () => {
          const reader=reopened.editor(), presentation=await workspace(reader,f.filename,'slides', testInfo);
          await presentation.canvas.click(); await reader.keyboard.press('Escape'); await reader.keyboard.press('End');
          await expect.poll(() => slidePosition(presentation.frame)).toEqual({active:before.total+1,total:before.total+1});
          await reader.keyboard.press('Tab'); await reader.keyboard.press('Enter');
          // Ожидание 1: После шага 4 в презентации виден добавленный П2 слайд с заголовком TEST_Слайд.
          expect(await selectedSlideText(presentation.frame)).toBe('TEST_Слайд');
        });
      } finally { await reopened.close(); }
    } finally { await entry.close(); }
  });
});
