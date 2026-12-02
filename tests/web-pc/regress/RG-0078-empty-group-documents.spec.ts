// Источник: Ввод ручных tests, строка 3669df80-6ba4-40a7-ae51-c08b42db5ebc
// Редакция: 4ee150b11281ce640414f4588b39ad837e891d29ebaf19e788b4a930888b1d69
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0078 Открыть пустой раздел «Документы» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Документы']);
    await expect(row.getByText('Документы', { exact: true })).toBeVisible();
    await test.step('1. Нажать «Документы».', async () => {
      await row.click();
      // Ожидание 1: После шага 1 открыт раздел «Документы» с сообщением «Общих документов пока нет».
      const details = peer.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Документы');
      await expect(details.getByText('Общих документов пока нет', { exact: true })).toBeVisible();
    });
  });
});
