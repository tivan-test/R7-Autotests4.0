// Источник: Ввод ручных tests, строка 5033eb80-7c9d-43b2-b16a-c50f70c966be
// Редакция: 5225a7ae750d17594239af4e2db35f0b29d5fe8d83f60a396797240f3ae7ad56
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withAppearance } from '../fixtures/contact-search/background-preview';

test('RG-0089 Вернуть исходный фон в предпросмотре', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withAppearance(page, testInfo, async f => {
    const b = await f.backgroundPair();
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      await b.original.click();
      await expect(b.original).toHaveClass(/background-list__item--active/);
      await b.expectRendered(b.originalImage);
    } }, async () => {
      await b.option.click();
      await expect(b.option).toHaveClass(/background-list__item--active/);
      await b.expectRendered(b.alternateImage);
      await test.step('1. Снова выбрать исходный фон.', async () => {
        await b.original.click();
        // Ожидание 1: После шага 1 в образце переписки снова виден исходный фон.
        await expect(b.original).toHaveClass(/background-list__item--active/);
        await f.preview.scrollIntoViewIfNeeded();
        await expect(f.preview.getByText('Ты уже выбрал новую тему?', { exact: true })).toBeVisible();
        await b.expectRendered(b.originalImage);
      });
    });
  });
});
