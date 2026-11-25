// Источник: Ввод ручных tests, строка 00aae0e6-ac92-42b2-98d6-f740ff9d0764
// Редакция: 6baf010becf820fd89a4e82dc871af59d67d82e259c4bf25b15cd7363b333ba2
import { expect, test } from '@playwright/test';
import { contacts, chatHeader } from '../fixtures/contact-cards/contact';
import { withPair } from '../fixtures/calls-and-stickers/call';

test('SM-0086 Открыть личную переписку из результата поиска', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async () => {
    await page.goto('/contacts');
    const ui = contacts(page);
    await expect(ui.row.getByTestId('chat-name')).toHaveText(ui.name);
    await ui.search.fill(ui.name);
    await expect(ui.result.getByTestId('chat-name')).toHaveText(ui.name);
    await test.step('1. Нажать на найденную строку П2.', async () => {
      await ui.result.click();
      // Ожидание 1: После шага 1 открылась личная переписка с П2 и доступен редактор сообщения.
      await expect(chatHeader(page)).toHaveText(ui.name);
      await expect(page.getByTestId('chat-keyboard-input')).toBeEditable();
    });
  });
});
