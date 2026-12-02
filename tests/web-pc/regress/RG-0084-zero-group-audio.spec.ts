// Источник: Ввод ручных tests, строка 2ddbbf62-20ba-4db4-8d1b-515a35f301a9
// Редакция: 4b556bdc8ba9a2dd18e6b085211fc8ca8b886031e9d9c0485ed3544dc744e2fe
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0084 Увидеть нулевой счётчик «Аудиофайлы» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (_peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Аудиофайлы']);
    await test.step('1. Найти строку «Аудиофайлы».', async () => {
      await expect(row.getByText('Аудиофайлы', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Аудиофайлы» равен 0.
      await expect(row.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
