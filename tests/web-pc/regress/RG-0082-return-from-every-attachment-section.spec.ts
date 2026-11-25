// Источник: Ввод ручных tests, строка 679c5409-480b-4d46-b3d7-9fe70d3c8eae
// Редакция: 267b9ee55e87705d095f51a8d36795036464cc65b096a1fe90d542dd6c0ece66
import { expect, test } from '@playwright/test';
import { withAttachmentPanel, sectionButtons } from '../fixtures/group-attachments/group-attachments';

test('RG-0082 Вернуться из раздела вложений в информацию той же группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withAttachmentPanel(browser, page, testInfo, 'plain', async (peer, panel, name) => {
    for (const [section, id] of Object.entries(sectionButtons)) {
      const item = panel.getByTestId(id);
      await expect(item.getByText(section, { exact: true })).toBeVisible();
      await item.click();
      const details = peer.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText(section);
      await test.step('1. Вернуться в «Информация о группе».', async () => {
        await details.getByTestId('info-panel-details-close-btn').click();
        // Ожидание 1: После шага 1 снова показана панель информации той же группы.
        await expect(details).toBeHidden();
        await expect(panel.getByText('Информация о группе', { exact: true })).toBeVisible();
        await expect(panel.getByTestId('chat-info-panel-room-info').getByText(name, { exact: true })).toBeVisible();
      });
    }
  });
});
