// Источник: Ввод ручных tests, строка cfa6f822-0846-4326-8aa4-b04c72a2a0ff
// Редакция: 2ab41257ede9c985dc265efc82466f8e8809b2b5a45504a5e398fdd54d54f637
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0086 Увидеть нулевой счётчик «Документы» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (_peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Документы']);
    await test.step('1. Найти строку «Документы».', async () => {
      await expect(row.getByText('Документы', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Документы» равен 0.
      await expect(row.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
