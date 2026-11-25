// Источник: Ввод ручных tests, строка 5d78a11b-6548-42eb-b628-7aa1790d7c60
import { expect, test } from '@playwright/test';
import { applicationItem, applicationLocation, expectHealthyPage, withTestCleanup } from '../fixtures/application';

test('SM-0040 Открыть приложение «Контакты» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Контакты'));
  await test.step('1. В открывшемся меню нажать «Контакты».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    await withTestCleanup({ page: destination, testInfo, cleanup: () => destination.close() }, async () => {
      // Ожидание 1: После шага 1 в браузере открыта страница приложения «Контакты».
      await expect(destination).toHaveURL(url => applicationLocation(url, 'https://contactsdeb123446.volav.ru'), { timeout: 30_000 });
      await expect(destination).toHaveTitle('Р7-Контакты');
      await expect(destination.getByText('Добавить контакт', { exact: true }).filter({ visible: true })).toBeVisible();
      await expectHealthyPage(destination);
    });
  });
});
