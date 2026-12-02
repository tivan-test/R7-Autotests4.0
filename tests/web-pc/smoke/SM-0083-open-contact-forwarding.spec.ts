// Источник: Ввод ручных tests, строка 22bb1d4c-aecb-4b38-b59f-2d9a73388859
// Редакция: ad01053fc83241ae561745f96e6690c92fae1d6ae87e9a9813a1e11181364da8
import { expect, test } from '@playwright/test';
import { contactInfo, contactChoice, withCommonGroup } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0083 Открыть выбор чата для карточки контакта', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCommonGroup(browser, page, testInfo, async () => {
    const { info } = await contactInfo(page);
    await test.step('1. Нажать «Поделиться контактом» в информационной панели П2.', async () => {
      await info.getByTestId('action-button-share-contact').click();
      // Ожидание 1: После шага 1 открыт выбор чата для карточки контакта.
      await expect(contactChoice(page)).toBeVisible();
      await expect(page.getByTestId('chats-list')).toBeVisible();
    });
  });
});
