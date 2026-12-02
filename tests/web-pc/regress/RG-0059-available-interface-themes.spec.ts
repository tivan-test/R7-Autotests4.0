// Источник: Ввод ручных tests, строка d42ad0f5-b37c-4449-ae03-3ef8ae184a96
// Редакция: 3e3601560bf2d3a240effef83fc20d6a8110403abd7310acbb1eb16dc7413a1c
import { expect, test } from '@playwright/test';
import { withSettings } from '../fixtures/contact-search/profile-settings';

test('RG-0059 Открыть список тем интерфейса', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withSettings(page, testInfo, async s => {
    await test.step('1. Нажать «Интерфейс» в окне настроек.', async () => {
      await s.tab('Интерфейс').click();
      // Ожидание 1: После шага 1 в окне «Настройки» видны варианты темы «Светлая» и «Темная».
      await expect(s.tab('Интерфейс')).toHaveClass(/--active/);
      await expect(s.tab('Светлая')).toBeVisible();
      await expect(s.tab('Темная')).toBeVisible();
    });
  });
});
