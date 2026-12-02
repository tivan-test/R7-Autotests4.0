// Источник: Ввод ручных tests, строка dc9a952c-fbe3-4e71-9b6b-85c4172a7fab
// Редакция: 614f2ee1d2a0e2603db4f9703a63ef00371c88fd64df73c9839e830b8ee3ce46
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0079 Открыть пустой раздел «Ссылки» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'link', async (peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Ссылки']);
    await expect(row.getByText('Ссылки', { exact: true })).toBeVisible();
    await test.step('1. Нажать «Ссылки».', async () => {
      await row.click();
      // Ожидание 1: После шага 1 открыт раздел «Ссылки» с сообщением «Общих ссылок пока нет».
      const details = peer.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Ссылки');
      await expect(details.getByText('Общих ссылок пока нет', { exact: true })).toBeVisible();
    });
  });
});
