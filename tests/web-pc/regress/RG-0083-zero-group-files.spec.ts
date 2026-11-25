// Источник: Ввод ручных tests, строка e3c82cb1-1797-4294-b0c4-53b8b2021728
// Редакция: fa8fbb2474570a94250c43a2ec3630e0ffaa10c51e59eb1d0430da8b5c8656d5
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0083 Увидеть нулевой счётчик «Файлы» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (_peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Файлы']);
    await test.step('1. Найти строку «Файлы».', async () => {
      await expect(row.getByText('Файлы', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Файлы» равен 0.
      await expect(row.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
