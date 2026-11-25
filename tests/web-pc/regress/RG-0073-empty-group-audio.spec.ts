// Источник: Ввод ручных tests, строка ba8c90cb-960f-45eb-a9c0-4af77ff0dc0c
// Редакция: 523c4d52f00c195f1bbfa58616303203f1696852b199c473c0ae13379eebe2a1
import { expect, test } from '@playwright/test';
import { withGroupPanel } from '../fixtures/profile-settings/media-section';

test('RG-0073 Открыть пустой раздел «Аудиофайлы» в группе', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withGroupPanel(browser, page, testInfo, false, async (second, panel) => {
    const item = panel.getByTestId('action-button-open-audios');
    await expect(item).toContainText('Аудиофайлы');
    await expect(item).toContainText(/\b0\b/);
    await test.step('1. Нажать «Аудиофайлы».', async () => {
      await item.click();
      // Ожидание 1: После шага 1 открыт раздел «Аудиофайлы» с сообщением «Общих аудиофайлов пока нет».
      const details = second.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Аудиофайлы');
      await expect(details.getByText('Общих аудиофайлов пока нет', { exact: true })).toBeVisible();
    });
  });
});
