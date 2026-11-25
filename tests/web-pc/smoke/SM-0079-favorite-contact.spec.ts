// Источник: Ввод ручных tests, строка 28834264-1718-43da-8c38-573cf16de3f3
// Редакция: a694ef29567e9b451b507393895f1df20efec6d6856aa00dc91e5e69f8a2e4f9
import { expect, test } from '@playwright/test';
import { withFavorite } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0079 Добавление контакта в избранные из меню чата', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withFavorite(browser, page, testInfo, false, async f => {
    await test.step('1. Выбрать «В избранные».', () => f.command(true).click());
    await test.step('2. Посмотреть строку П2 и снова открыть её меню.', async () => {
      await expect(f.row).toBeVisible();
      // Ожидание 1: После шага 2 на строке П2 появилась отметка избранного контакта. В меню доступно «Удалить из избранных».
      await expect(f.mark).toBeVisible();
      await expect(f.menu).toBeHidden();
      await f.open();
      await expect(f.command(false)).toBeVisible();
    });
  });
});
