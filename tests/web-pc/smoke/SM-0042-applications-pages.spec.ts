// Источник: Ввод ручных tests, строка f658ecd2-79ce-4872-9d86-818cec50e407
import { expect, test } from '@playwright/test';
import { applicationItem, expectHealthyPage, withTestCleanup } from '../fixtures/application';
import { applicationLandingState } from '../fixtures/application-landing';

test('SM-0042 Открыть приложение «Страницы» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Страницы'));
  await test.step('1. В открывшемся меню нажать «Страницы».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    await withTestCleanup({ page: destination, testInfo, cleanup: () => destination.close() }, async () => {
      // Ожидание 1: После шага 1 в браузере открыта страница приложения «Страницы».
      await expect.poll(() => applicationLandingState(destination,
        ['https://pagesdeb123446.volav.ru'],
        /^Мои страницы$/iu), { timeout: 30_000 }).toEqual({ applicationRoute: true, visibleInterface: true });
      await expectHealthyPage(destination);
    });
  });
});
