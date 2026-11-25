// Источник: Ввод ручных tests, строка 9545b198-9a16-4ea6-a143-4a44d8c7e1f8
// Редакция: 7d6274ef27a0724463b4eb965cf7ecbc75d991fb9d47d984ddb927383e256ab4
import { expect, test } from '@playwright/test';
import { contactInfo, withCommonGroup, chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0082 Открытие группы из «Общих чатов» контакта', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCommonGroup(browser, page, testInfo, async group => {
    const { info } = await contactInfo(page);
    const common = info.getByText('Общие чаты', { exact: true });
    const list = page.getByTestId('info-panel-details-content');
    const chosen = list.getByText(group, { exact: true });
    await common.click();
    await expect(chosen).toBeVisible();
    await test.step('1. Нажать строку общей группы с известным названием.', async () => {
      await chosen.click();
      // Ожидание 1: После шага 1 открыта история выбранной группы, в заголовке указано её название.
      await expect(chatHeader(page)).toHaveText(group);
      await expect(page.getByTestId('chat-main').getByTestId('messages-list')).toBeVisible();
    });
  });
});
