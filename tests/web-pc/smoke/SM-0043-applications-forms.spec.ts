// Источник: Ввод ручных tests, строка 89fe8908-dd0b-4cb1-bd27-297b33bcd8b1
import { expect, test } from '@playwright/test';
import { applicationItem, expectHealthyPage, withTestCleanup } from '../fixtures/application';
import { applicationLandingState } from '../fixtures/application-landing';

test('SM-0043 Открыть приложение «Формы» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Формы'));
  await test.step('1. В открывшемся меню нажать «Формы».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    await withTestCleanup({ page: destination, testInfo, cleanup: () => destination.close() }, async () => {
      // Ожидание 1: После шага 1 в браузере открыта страница приложения «Формы».
      await expect.poll(() => applicationLandingState(destination,
        ['https://formsdeb123446.volav.ru', 'https://pagesdeb123446.volav.ru'],
        /^Мои формы$/iu), { timeout: 30_000 }).toEqual({ applicationRoute: true, visibleInterface: true });
      await expectHealthyPage(destination);
    });
  });
});
