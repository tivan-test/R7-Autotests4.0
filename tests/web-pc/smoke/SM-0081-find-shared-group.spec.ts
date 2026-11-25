// Источник: Ввод ручных tests, строка 1ff86b35-96b5-4444-b28b-73ed027d32e9
// Редакция: 675bac09f04bbf13aab031e42b9410058bbd0c258e4ae80cd7cf18c997931b75
import { expect, test } from '@playwright/test';
import { contactInfo, withCommonGroup } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0081 Общая группа в списке «Общие чаты» контакта', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCommonGroup(browser, page, testInfo, async group => {
    const { info } = await contactInfo(page);
    const common = info.getByText('Общие чаты', { exact: true });
    const list = page.getByTestId('info-panel-details-content');
    const chosen = list.getByText(group, { exact: true });
    await test.step('1. Нажать «Общие чаты».', () => common.click());
    await test.step('2. Найти в списке уникальное название созданной группы.', async () => {
      // Ожидание 1: После шага 2 в «Общих чатах» контакта П2 видна созданная для проверки группа.
      await expect(list).toBeVisible();
      await expect(chosen).toBeVisible();
    });
  });
});
