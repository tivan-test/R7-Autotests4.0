// Источник: Ввод ручных tests, строка 630141c1-89d6-47ad-bbb5-4f37793b8393
// Редакция: d2b2dad0cb56cef0aeebd8b37d865a94cb649930573c79b3030a4051cfc8c358
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withAppearance } from '../fixtures/contact-search/rendered-appearance';

test('RG-0061 Выбрать тёмную тему в предпросмотре', {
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
      await f.tab('Светлая').click();
      await expect(f.theme).toHaveText('Светлая');
      await test.step('1. Выбрать «Темная».', async () => {
        await f.tab('Темная').click();
        // Ожидание 1: После шага 1 выделена «Темная», образец переписки показан в тёмных тонах.
        await expect(f.theme).toHaveText('Темная');
        await expect(f.preview).toHaveAttribute('data-theme', 'dark');
        const sample = f.preview.getByText('Ты уже выбрал новую тему?', { exact: true });
        await expect(sample).toBeVisible();
        // Техдолг: .message__babble; проверен: уникален и работает; тематическая заливка у видимого образца сообщения.
        const bubble = f.preview.locator('.message__babble').filter({ has: page.getByText('Ты уже выбрал новую тему?', { exact: true }) });
        await expect.poll(() => bubble.evaluate(el => {
          const [red, green, blue, alpha = 1] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!.map(Number);
          return alpha === 1 && (red + green + blue) / 3 < 110;
        })).toBe(true);
      });
    });
  });
});
