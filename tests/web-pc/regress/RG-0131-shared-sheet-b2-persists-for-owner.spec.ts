// Источник: Ввод ручных tests, строка 6153469d-63ee-49d2-8adb-4182358a159c
// Редакция: 31c9aa72e7aefecca7e72c5ce8b77938c2b9a4f7428242aecaa2e021c6b7d6fb
import { expect, test } from '@playwright/test';
import { workspace, selectB2, expectFormulaValue } from '../fixtures/collaborative-documents/revisions/90f2cfeac29c0885/office-workspace';
import { openCard } from '../fixtures/collaborative-documents/office-card';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';

test('RG-0131 Правка таблицы от П2 видна П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'sheet', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = f.receive();
    await expect(incoming).toHaveClass(/\bincoming__/);
    await expect(incoming).toHaveAttribute('data-option', 'r7-document');
    const editing = await openCard(f.guest!, incoming, f.filename, true);
    try {
      await editing.choose();
      const view = await workspace(editing.editor(), f.filename, 'sheet');
      const formula = await selectB2(view.frame);
      const saved = view.frame.getByText(/^(Все изменения сохранены|All changes saved)$/).filter({ visible: true });
      const value = 'TEST_Ячейка_' + crypto.randomUUID();
      await test.step('1. На П2 ввести уникальный текст TEST_Ячейка в ячейку B2.', async () => {
        await expect(saved).toHaveCount(0);
        await expect(formula).toBeEditable();
        await formula.fill(value);
      });
      await test.step('2. Подтвердить ввод.', () => formula.press('Enter'));
      await test.step('3. Сохранить изменение штатным способом или дождаться отметки автосохранения.', async () => {
        await editing.editor().keyboard.press('ControlOrMeta+s');
        await expect(saved).toBeVisible({ timeout: 20_000 });
        const checked = await selectB2(view.frame);
        await expectFormulaValue(checked, value);
        await editing.close();
      });
      const reopened = await test.step('4. На П1 заново открыть этот же файл из исходящего сообщения.', () => openCard(page, sent, f.filename, false));
      try {
        await reopened.choose();
        await test.step('5. Проверить изменённое место.', async () => {
          const reader = await workspace(reopened.editor(), f.filename, 'sheet');
          const address = await selectB2(reader.frame);
          // Ожидание 1: После шага 5 в ячейке B2 видно именно то значение, которое ввёл П2.
          await expect(address).toBeVisible();
          await expectFormulaValue(address, value);
        });
      } finally { await reopened.close(); }
    } finally { await editing.close(); }
  });
});
