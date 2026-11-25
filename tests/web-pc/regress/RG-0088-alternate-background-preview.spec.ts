// Источник: Ввод ручных tests, строка 131212d5-ea6c-4090-b00c-8729c2f6e7fc
// Редакция: 4d6bd5a4d70e6e92c1fa4469cb870aca0b752d5140e77c285d86b2842220924e
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withAppearance } from '../fixtures/contact-search/background-preview';

test('RG-0088 Выбрать другой фон в предпросмотре чата', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withAppearance(page, testInfo, async f => {
    const b = await f.backgroundPair();
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      await b.original.click();
      await expect(b.original).toHaveClass(/background-list__item--active/);
      await b.expectRendered(b.originalImage);
    } }, async () => {
      await test.step('1. Выбрать встроенный фон, отличающийся от исходного.', async () => {
        await b.option.click();
        // Ожидание 1: После шага 1 выделена выбранная миниатюра. За сообщениями в образце переписки виден выбранный фон.
        await expect(b.option).toHaveClass(/background-list__item--active/);
        await f.preview.scrollIntoViewIfNeeded();
        await expect(f.preview.getByText('Ты уже выбрал новую тему?', { exact: true })).toBeVisible();
        await b.expectRendered(b.alternateImage);
      });
    });
  });
});
