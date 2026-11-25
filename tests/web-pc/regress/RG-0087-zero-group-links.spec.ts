// Источник: Ввод ручных tests, строка 1962b0d3-7fb3-41ba-96e3-a54d2cd0ee5f
// Редакция: cf4fbdea540aef2b278cd0b6761f9e4c45c4a2b9c2ca2211509f345ac35d3f3f
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0087 Увидеть нулевой счётчик «Ссылки» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'link', async (_peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Ссылки']);
    await test.step('1. Найти строку «Ссылки».', async () => {
      await expect(row.getByText('Ссылки', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Ссылки» равен 0.
      await expect(row.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
