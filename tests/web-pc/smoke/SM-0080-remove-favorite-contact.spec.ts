// Источник: Ввод ручных tests, строка 5ddb1260-8a25-44a6-a66b-12d100bfa473
// Редакция: 3c051d70d5db1d05b729d3134825f7fd3603e1e93c0850d85b011d9da2f276b0
import { expect, test } from '@playwright/test';
import { withFavorite } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0080 Удаление контакта из избранных через меню чата', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withFavorite(browser, page, testInfo, true, async f => {
    await test.step('1. Выбрать «Удалить из избранных».', () => f.command(false).click());
    await test.step('2. Посмотреть строку П2 в списке.', async () => {
      await expect(f.row).toBeVisible();
      // Ожидание 1: После шага 2 личный чат с П2 остаётся в списке. Отметка избранного контакта на его строке исчезла.
      await expect(f.mark).toBeHidden();
      await expect(f.row).toBeVisible();
    });
  });
});
