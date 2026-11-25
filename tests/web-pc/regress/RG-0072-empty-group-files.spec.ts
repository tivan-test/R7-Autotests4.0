// Источник: Ввод ручных tests, строка bc96c677-5d54-4545-b201-c4f806d654ba
// Редакция: b5f25c4a891b44c1ac922f755121633dd82e8c36604c676580e7c940c3fc3bfa
import { expect, test } from '@playwright/test';
import { withGroupPanel } from '../fixtures/profile-settings/media-section';

test('RG-0072 Открыть пустой раздел «Файлы» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withGroupPanel(browser, page, testInfo, false, async (second, panel) => {
    const item = panel.getByTestId('action-button-open-files');
    await expect(item).toContainText('Файлы');
    await expect(item).toContainText(/\b0\b/);
    await test.step('1. Нажать «Файлы».', async () => {
      await item.click();
      // Ожидание 1: После шага 1 открыт раздел «Файлы» с сообщением «Общих файлов пока нет».
      const details = second.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Файлы');
      await expect(details.getByText('Общих файлов пока нет', { exact: true })).toBeVisible();
    });
  });
});
