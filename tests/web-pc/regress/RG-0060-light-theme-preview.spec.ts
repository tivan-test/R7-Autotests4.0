// Источник: Ввод ручных tests, строка 22a56491-6e2d-4f4b-865e-40cb65ea33e4
// Редакция: 55d53a28553efeee3543b434282e97ed05b715d814a4867d74b599dafc6c8fad
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withAppearance } from '../fixtures/contact-search/rendered-appearance';

test('RG-0060 Выбрать светлую тему в предпросмотре', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withAppearance(page, testInfo, async f => {
    const original = (await f.theme.innerText()).trim();
    const originalTheme = await f.preview.getAttribute('data-theme');
    if (!originalTheme || !original) throw Error('Исходная тема не определена.');
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      await f.tab(original).click();
      await expect(f.theme).toHaveText(original);
      await expect(f.preview).toHaveAttribute('data-theme', originalTheme);
    } }, async () => {
      await f.tab('Темная').click();
      await expect(f.theme).toHaveText('Темная');
      await test.step('1. Выбрать «Светлая» в блоке «Тема системы».', async () => {
        await f.tab('Светлая').click();
        // Ожидание 1: После шага 1 выделена «Светлая», образец переписки показан в светлых тонах.
        await expect(f.theme).toHaveText('Светлая');
        await expect(f.preview).toHaveAttribute('data-theme', 'light');
        const sample = f.preview.getByText('Ты уже выбрал новую тему?', { exact: true });
        await expect(sample).toBeVisible();
        // Техдолг: .message__babble; проверен: уникален и работает; тематическая заливка у видимого образца сообщения.
        const bubble = f.preview.locator('.message__babble').filter({ has: page.getByText('Ты уже выбрал новую тему?', { exact: true }) });
        await expect.poll(() => bubble.evaluate(el => {
          const [red, green, blue, alpha = 1] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!.map(Number);
          return alpha === 1 && (red + green + blue) / 3 > 170;
        })).toBe(true);
      });
    });
  });
});
