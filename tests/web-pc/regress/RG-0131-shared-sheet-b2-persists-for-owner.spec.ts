// Источник: Ввод ручных tests, строка 6153469d-63ee-49d2-8adb-4182358a159c
// Редакция: 31c9aa72e7aefecca7e72c5ce8b77938c2b9a4f7428242aecaa2e021c6b7d6fb
import { expect, test } from '@playwright/test';
import { workspace, selectB2 } from '../fixtures/collaborative-documents/office-workspace';
import { openCard } from '../fixtures/collaborative-documents/collaborative-file';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/collaborative-file';

test('RG-0131 Правка таблицы от П2 видна П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'sheet', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = f.receive();
    const editing = await openCard(f.guest!, incoming, f.filename, true);
    try {
      await editing.choose();
      const view = await workspace(editing.editor(), f.filename, 'sheet');
      const formula = await selectB2(view.frame);
      const value = 'TEST_Ячейка_' + crypto.randomUUID();
      await test.step('1. На П2 ввести уникальный текст TEST_Ячейка в ячейку B2.', () => formula.fill(value));
      await test.step('2. Подтвердить ввод.', () => formula.press('Enter'));
      await test.step('3. Сохранить изменение штатным способом или дождаться отметки автосохранения.', async () => {
        await editing.editor().keyboard.press('ControlOrMeta+s');
        const checked = await selectB2(view.frame);
        await expect(checked).toHaveValue(value);
      });
      const reopened = await openCard(page, sent, f.filename, false);
      try {
        await test.step('4. На П1 заново открыть этот же файл из исходящего сообщения.', () => reopened.choose());
        await test.step('5. Проверить изменённое место.', async () => {
          const reader = await workspace(reopened.editor(), f.filename, 'sheet');
          const address = await selectB2(reader.frame);
          // Ожидание 1: После шага 5 в ячейке B2 видно именно то значение, которое ввёл П2.
          await expect(address).toHaveValue(value);
        });
      } finally { await reopened.close(); }
    } finally { await editing.close(); }
  });
});
