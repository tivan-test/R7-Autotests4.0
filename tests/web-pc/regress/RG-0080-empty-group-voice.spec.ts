// Источник: Ввод ручных tests, строка 837d7a0f-e3e6-4331-a079-f2b91cbbebbc
// Редакция: d7732da71513c265a1f32e6d3fe33c9b825453460db2529b2db76b6c0e038a84
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0080 Открыть пустой раздел «Голосовые сообщения» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (peer, panel) => {
    const row = panel.getByTestId(sectionButtons['Голосовые сообщения']);
    await expect(row.getByText('Голосовые сообщения', { exact: true })).toBeVisible();
    await test.step('1. Нажать «Голосовые сообщения».', async () => {
      await row.click();
      // Ожидание 1: После шага 1 открыт раздел «Голосовые сообщения» с сообщением «Общих голосовых сообщений пока нет».
      const details = peer.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Голосовые сообщения');
      await expect(details.getByText('Общих голосовых сообщений пока нет', { exact: true })).toBeVisible();
    });
  });
});
