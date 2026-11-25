// Источник: Ввод ручных tests, строка 970530d3-d54a-4bba-abc7-d7222a685f65
import { expect, test } from '@playwright/test';
import { applicationItem, expectHealthyPage, withTestCleanup } from '../fixtures/application';
import { applicationLandingState } from '../fixtures/application-landing';

test('SM-0039 Открыть приложение «Графика» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Графика'));
  await test.step('1. В открывшемся меню нажать «Графика».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    await withTestCleanup({ page: destination, testInfo, cleanup: () => destination.close() }, async () => {
      // Ожидание 1: После шага 1 в браузере открыта страница приложения «Графика».
      await expect.poll(() => applicationLandingState(destination,
        ['https://drawdeb123446.volav.ru'],
        /^(?:Сохранять диаграммы в\s*:?|Создать новую диаграмму|Открыть существующую диаграмму)$/iu), { timeout: 30_000 }).toEqual({ applicationRoute: true, visibleInterface: true });
      await expectHealthyPage(destination);
    });
  });
});
