// Источник: Ввод ручных tests, строка 5e5ee97e-fe6b-445b-a24d-33e727757d8b
// Редакция: 7717bbd57907944ccf112cdf635d82b322f196292d84552b52d58da9a8c1f761
import { expect, test } from '@playwright/test';
import { confirmedAutoWordName, withAutomaticWord } from '../fixtures/shared-files/automatic-word';

test('RG-0295 Создать документ с автоматическим именем, оставив название пустым', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withAutomaticWord(page,testInfo,async f => {
    await test.step('1. Нажать «Создать». Дождаться подтверждения.', async () => { await expect(f.field).toHaveValue(''); await f.create(); await f.created(); });
    const title = await test.step('2. Записать присвоенное имя.', () => confirmedAutoWordName(f.dialog));
    await test.step('3. Нажать «Закрыть».', async () => {
      await f.closeNotice();
      // Ожидание 1: После шага 3 приложение присвоило имя с префиксом «Документ_», датой и временем.
      expect(title).toMatch(/^Документ_\d{2}\.\d{2}\.\d{4}_\d{2}:\d{2}:\d{2}$/);
    });
    await test.step('4. Посмотреть название документа у поля ввода.', async () => {
      // Ожидание 2: После шага 4 у подготовленного вложения указано то же имя.
      await expect(f.preview).toHaveCount(1);
      const shown = f.preview.getByText(title, { exact: true }).or(f.preview.getByText(title + '.docx', { exact: true }));
      await expect(shown).toBeVisible();
    });
  });
});
