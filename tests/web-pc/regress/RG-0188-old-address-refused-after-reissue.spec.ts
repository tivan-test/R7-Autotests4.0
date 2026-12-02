// Источник: Ввод ручных tests, строка 66b848bb-107c-4ef7-9101-e99e23754d17
// Редакция: 06c687a5e83548c85eefe90e705cffbaa2adbc1a4b2c022130e1f49d58f216fb
import { expect, test } from '@playwright/test';
import { groupTile } from '../fixtures/conferences/group';
import { invitationUi } from '../fixtures/group-permissions/group-access';
import { withInvitedGroup } from '../fixtures/group-invitations/invited-group';
import { replaceGroupLink } from '../fixtures/group-numbers/access-lifecycle';

test('RG-0188 Открыть у П3 старую ссылку после выдачи новой и проверить отказ', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false, third: true }, async f => {
    const urls = await replaceGroupLink(page, f.name, await f.openOwnerPanel());
    const guest = f.third!;
    await test.step('1. Открыть старый адрес в отдельной сессии П3.', async () => {
      await guest.goto(urls.old);
      // Ожидание 1: После шага 1 старый адрес не позволяет П3 вступить в эту группу.
      await expect(guest.getByText('Ссылка не найдена', { exact: true })).toBeVisible();
      await expect(invitationUi(guest, f.name).join).toBeHidden();
      await expect(groupTile(guest, f.name)).toHaveCount(0);
    });
  });
});
