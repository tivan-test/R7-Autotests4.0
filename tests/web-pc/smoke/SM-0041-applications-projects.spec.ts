// Источник: Ввод ручных tests, строка 5d405866-1502-45ed-91b5-29cac2a454d0
import { expect, test } from '@playwright/test';
import { applicationItem, applicationLocation, expectHealthyPage, withTestCleanup } from '../fixtures/application';

test('SM-0041 Открыть приложение «Проекты» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Проекты'));
  await test.step('1. В открывшемся меню нажать «Проекты».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    await withTestCleanup({ page: destination, testInfo, cleanup: () => destination.close() }, async () => {
      // Ожидание 1: После шага 1 в браузере открыта страница приложения «Проекты».
      await expect(destination).toHaveURL(url => applicationLocation(url, 'https://projectsdeb123446.volav.ru'), { timeout: 30_000 });
      await expect(destination).toHaveTitle('Р7-Проекты');
      await expect(destination.getByText('Мои проекты', { exact: true }).filter({ visible: true })).toBeVisible();
      await expectHealthyPage(destination);
    });
  });
});
