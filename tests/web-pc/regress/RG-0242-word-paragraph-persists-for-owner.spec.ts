// Источник: Ввод ручных tests, строка 4907b3f3-4076-4371-8b75-01c6e2869acd
// Редакция: 2274c3032abb3a3a4dc5d70fecf894ae02d07cce35c067a46e6b854adec96283
import { expect, test } from '@playwright/test';
import { withCollaborativeFile } from '../fixtures/chat-events/revisions/e79c3f102ba6a204/word-file';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { copyParagraphsFromWord, wordEditor } from '../fixtures/chat-events/word-editor';

test('RG-0242 Правка документа от П2 видна П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'doc', browser, async f => {
    await f.prepareDraft();
    const outgoing = await f.send(), incoming = f.receive();
    const editing = await openCard(f.guest!, incoming, f.filename, true);
    try {
      await editing.choose();
      const editor = editing.editor(), word = await wordEditor(editor, f.filename);
      const saved = word.frame.getByText(/^(Все изменения сохранены|All changes saved)$/, { exact: true }).filter({ visible: true });
      const paragraph = 'TEST_Абзац_' + crypto.randomUUID();
      await test.step('1. На П2 ввести в отдельный абзац уникальный текст TEST_Абзац.', async () => {
        await expect(saved).toHaveCount(0);
        await word.surface.click();
        await editor.keyboard.press('ControlOrMeta+End');
        await editor.keyboard.press('Enter');
        await editor.keyboard.insertText(paragraph);
      });
      await test.step('2. Сохранить изменение штатным способом или дождаться отметки автосохранения.', async () => {
        await editor.keyboard.press('ControlOrMeta+s');
        await expect(saved).toBeVisible({ timeout: 20_000 });
        await editing.close();
      });
      const reader = await test.step('3. На П1 заново открыть этот же файл из исходящего сообщения.', () => openCard(page, outgoing, f.filename, false));
      try {
        await reader.choose();
        await test.step('4. Проверить изменённое место.', async () => {
          // Ожидание 1: После шага 4 в документе виден добавленный абзац с точным текстом П2.
          expect(await copyParagraphsFromWord(reader.editor(), f.filename)).toContain(paragraph);
        });
      } finally { await reader.close(); }
    } finally { await editing.close(); }
  });
});
