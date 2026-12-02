// Источник: Ввод ручных tests, строка a0e1b0a4-e699-4702-a5fe-ba81e66bf03f
// Редакция: 4480d20c5e34d2bb88220928da12c778ba64f163f6804351d900355dd47ff89c
import { expect, test } from '@playwright/test';
import { withGroupPanel } from '../fixtures/profile-settings/media-section';

test('RG-0074 Открыть пустой раздел «Видеофайлы» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withGroupPanel(browser, page, testInfo, false, async (second, panel) => {
    const item = panel.getByTestId('action-button-open-videos');
    await expect(item).toContainText('Видеофайлы');
    await expect(item).toContainText(/\b0\b/);
    await test.step('1. Нажать «Видеофайлы».', async () => {
      await item.click();
      // Ожидание 1: После шага 1 открыт раздел «Видеофайлы» с сообщением «Общих видеофайлов пока нет».
      const details = second.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Видеофайлы');
      await expect(details.getByText('Общих видеофайлов пока нет', { exact: true })).toBeVisible();
    });
  });
});
