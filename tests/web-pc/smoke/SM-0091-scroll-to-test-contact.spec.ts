// Источник: Ввод ручных tests, строка 9d3b1c02-73c3-4540-8760-c178e0f3dfe0
// Редакция: 55fee474ec0a84f987062f808e309467d5dbe17dd6a8b1086dc50ee7c5b8a4db
import { expect, test } from '@playwright/test';
import { withPair, participantName } from '../fixtures/calls-and-stickers/call';

test('SM-0091 П2 виден в списке контактов П1', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async () => {
    await page.getByTestId('sidebar-contacts-link').click();
    await expect(page).toHaveURL(/\/contacts(?:[/?#]|$)/);
    // Техдолг: .contacts-list--address-book; проверен: уникален и работает; основной список ContactList.
    const book = page.locator('.contacts-list--address-book');
    const peerName = participantName(2);
    // Техдолг: .contacts-list__item; проверен: уникален и работает; строки адресной книги ContactList.
    const rows = book.locator('.contacts-list__item');
    // Техдолг: .contact-header__name; проверен: уникален и работает; название контакта внутри строки ContactItem.
    const name = page.locator('.contact-header__name').and(page.getByText(peerName, { exact: true }));
    const row = rows.filter({ has: name });
    await expect(rows).not.toHaveCount(0);
    await test.step('1. Прокрутить список до записи П2.', async () => {
      await book.hover();
      await expect.poll(async () => {
        if (await row.count()) return true;
        await page.mouse.wheel(0, 640);
        return false;
      }, { timeout: 15000, intervals: [150, 250] }).toBe(true);
      await row.scrollIntoViewIfNeeded();
      // Ожидание 1: После шага 1 в списке видна строка с именем тестового П2.
      await expect(row).toBeInViewport();
      await expect(row.getByText(peerName, { exact: true })).toHaveText(peerName);
    });
  });
});
