// Источник: Ввод ручных tests, строка 04c0b1e0-6014-4e4a-8dc3-ccf3d76cad86
// Редакция: 40db12a3157bde6d69c7b2536e3afb16b9848a6620ad00549feb11cdff6b46cf
import { expect, test } from '@playwright/test';
import { contacts } from '../fixtures/contact-cards/contact';
import { withPair } from '../fixtures/calls-and-stickers/call';

test('SM-0084 Найти П2 по имени и увидеть выделенное совпадение', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async () => {
    await page.goto('/contacts');
    const ui = contacts(page);
    await expect(ui.row.getByTestId('chat-name')).toHaveText(ui.name);
    await test.step('1. Ввести имя тестового аккаунта П2 в поиск.', async () => {
      await ui.search.fill(ui.name);
      // Ожидание 1: После шага 1 в результатах есть контакт П2, совпадающий текст его имени выделен.
      await expect(ui.result).toBeVisible();
      const name = ui.result.getByTestId('chat-name');
      await expect(name).toHaveText(ui.name);
      await expect.poll(() => name.evaluate((el, text) => [...el.querySelectorAll('mark,.text--search')].some(mark => mark.checkVisibility({ visibilityProperty: true }) && mark.textContent?.trim() === text), ui.name)).toBe(true);
    });
  });
});
