// Источник: Ввод ручных tests, строка 27dcdbdb-f3ed-4ec2-a8cc-a16b8e58394d
// Редакция: 8a2ccf4bf1a1e606d24f87e4ddf992dd3a544567d3da47a5bcc855225a80c074
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0085 Увидеть нулевой счётчик «Видеофайлы» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (_peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Видеофайлы']);
    await test.step('1. Найти строку «Видеофайлы».', async () => {
      await expect(row.getByText('Видеофайлы', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Видеофайлы» равен 0.
      await expect(row.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
