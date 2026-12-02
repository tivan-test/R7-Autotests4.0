// Источник: Ввод ручных tests, строка 05e259e0-8f1a-42a4-8498-b7d08cce9400
// Редакция: 50a3d7ba9fbf8d641181d6bcbd60de4e29ee28a52c1c5387543764f2c906531b
import { expect, test } from '@playwright/test';
import { settings } from '../fixtures/profile-settings/profile';

test('SM-0100 Открыть вкладку «Звук и видео»', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const dialog = await settings(page);
  await test.step('1. Нажать «Звук и видео» в окне настроек.', async () => {
    const tab = dialog.getByRole('listitem').filter({ has: page.getByText('Звук и видео', { exact: true }) });
    await tab.click();
    // Ожидание 1: После шага 1 выбрана вкладка «Звук и видео».
    await expect(tab).toHaveClass(/--active/);
  });
});
