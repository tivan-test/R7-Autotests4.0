// Источник: Ввод ручных tests, строка 1b3e0d3e-b1fe-4b0c-a6c1-0a443ad25faf
// Редакция: c1eda96e71d5cf56ea980cb69548abb1910c8c3b55efd952fe12d5693010ac73
import { expect, test } from '@playwright/test';
import { withGroupPanel } from '../fixtures/profile-settings/media-section';

test('RG-0071 Открыть пустой раздел «Фотографии» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withGroupPanel(browser, page, testInfo, true, async (second, panel) => {
    const item = panel.getByTestId('action-button-open-images');
    await expect(item).toContainText('Фотографии');
    await expect(item).toContainText(/\b0\b/);
    await test.step('1. Нажать «Фотографии».', async () => {
      await item.click();
      // Ожидание 1: После шага 1 открыт раздел «Фотографии» с сообщением «Общих фотографий пока нет».
      const details = second.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Фотографии');
      await expect(details.getByText('Общих фотографий пока нет', { exact: true })).toBeVisible();
    });
  });
});
