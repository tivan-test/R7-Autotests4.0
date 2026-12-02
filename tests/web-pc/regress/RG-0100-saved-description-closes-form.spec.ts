// Источник: Ввод ручных tests, строка 9a83cd9d-52cb-4e01-8b0c-abf7e4fbeada
// Редакция: 501d48e8c727df5b20190c9b41f7e5d26d961c4bfac6797a714ebcdf778c4b4e
import { expect, test } from '@playwright/test';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withTestGroup, groupSettings } from '../fixtures/group-notifications/group-management';

test('RG-0100 Вернуться в чат группы после сохранения описания', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const s = await groupSettings(page, name);
    await s.description.fill('TEST_Описание');
    await test.step('1. Нажать «Сохранить».', async () => {
      await s.save.click();
      // Ожидание 1: После шага 1 форма закрылась, открыт чат группы.
      await expect(s.form).toBeHidden();
      await expect(chatHeader(page)).toHaveText(name);
      await expect(page.getByTestId('messages-list')).toBeVisible();
    });
  });
});
