// Источник: Ввод ручных tests, строка 6242a0b0-98d0-41ab-93be-5842ecce67a8
// Редакция: de1127dfe442681544ffb291ac56c575f4fa7bf9de6c965430761708d8ccee3a
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0081 Увидеть нулевой счётчик «Фотографии» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'avatar', async (_peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Фотографии']);
    await test.step('1. Найти строку «Фотографии».', async () => {
      await expect(row.getByText('Фотографии', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Фотографии» равен 0.
      await expect(row.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
