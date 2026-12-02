// Источник: Ввод ручных tests, строка ce687ff1-d494-4665-a9a1-d0086375dc20
// Редакция: 9086880e3cd78becc8734bc2907594081a43f44686a18e1725d89249306bd6d7
import { expect, test } from '@playwright/test';
import { withSettings } from '../fixtures/contact-search/profile-settings';

test('RG-0064 Открыть вкладку «Локализация»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withSettings(page, testInfo, async s => {
    await s.tab('Звук и видео').click();
    await expect(s.tab('Звук и видео')).toHaveClass(/--active/);
    await test.step('1. Нажать «Локализация» в окне настроек.', async () => {
      await s.tab('Локализация').click();
      // Ожидание 1: После шага 1 выбрана вкладка «Локализация».
      await expect(s.tab('Локализация')).toHaveClass(/--active/);
      await expect(s.tab('Звук и видео')).not.toHaveClass(/--active/);
    });
  });
});
