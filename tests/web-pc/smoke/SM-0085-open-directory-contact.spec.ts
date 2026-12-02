// Источник: Ввод ручных tests, строка 29a42366-bfbe-46ec-9b53-d79af068d6d9
// Редакция: 085e4533544e0c27136a4ea02d4da0aed0fc035a4209c248f734e40788d93553
import { expect, test } from '@playwright/test';
import { contacts, chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withPair } from '../fixtures/calls-and-stickers/call';

test('SM-0085 Из строки контакта открывается чат с П2', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async () => {
    await page.goto('/contacts');
    const ui = contacts(page);
    await expect(ui.rowName).toHaveText(ui.name);
    await test.step('1. Нажать строку П2.', async () => {
      await ui.row.click();
      // Ожидание 1: После шага 1 строка выделена. Справа открыта личная переписка, имя в заголовке совпадает с именем П2.
      await expect(ui.row).toHaveClass(/\bcontacts-list__item--active\b/);
      await expect(chatHeader(page)).toHaveText(ui.name);
      await expect(page.getByTestId('chat-keyboard-input')).toBeEditable();
    });
  });
});
