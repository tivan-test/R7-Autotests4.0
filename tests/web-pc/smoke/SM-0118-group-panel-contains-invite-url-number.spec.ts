// Источник: Ввод ручных tests, строка f709bf78-1f80-4cf8-8252-06b46a9c5fc9
// Редакция: 3be2f5e370d7ad627060a18ee1fa90043015379612dfbe6b36d0b0be888a8241
import { expect, test } from '@playwright/test';
import { numberedInvitation } from '../fixtures/group-links/numbered-invitation';
import { accessPanel, fullAddress, extensionDigits } from '../fixtures/group-invitations/invited-group';

test('SM-0118 Увидеть в информации группы те же ссылку и номер, что в приглашении', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await numberedInvitation(browser, page, testInfo, async f => {
    const url = await fullAddress(f.invite.link);
    const allocated=f.invite.modal.getByText(/\*[1-9]\d*\*/).filter({visible:true});
    await expect(allocated).toBeVisible();
    const phone = (await allocated.innerText()).match(/\*([1-9]\d*)\*/)?.[1];
    expect(phone).toBeTruthy();
    await f.invite.close();
    const panel = await test.step('1. Открыть панель «Информация о группе».', () => f.openOwnerPanel());
    const ui = accessPanel(panel);
    await test.step('2. Прокрутить ниже списка вложений.', async () => {
      await ui.address.scrollIntoViewIfNeeded();
      // Ожидание 1: После шага 2 видны строка той же ссылки со сроком «без срока» и строка добавочного номера. Номер совпадает с указанным в приглашении.
      await expect(ui.url).toBeVisible();
      expect((await fullAddress(ui.url)) === url).toBe(true);
      await expect(ui.expiry).toBeVisible();
      await expect(ui.expiry).toBeInViewport();
      await expect(ui.expiry).toContainText(/без срока/i);
      await expect(ui.number).toBeVisible();
      expect((await extensionDigits(ui.digits)) === phone).toBe(true);
    });
  });
});
