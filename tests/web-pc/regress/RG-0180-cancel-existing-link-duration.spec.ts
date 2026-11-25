// Источник: Ввод ручных tests, строка b3f0d096-d52a-4d9e-af0d-1f59bf4fe5f7
// Редакция: e838eea91667a0e7557b158ad623464a26c21fe451f537d0d5abec992e63c136
import { expect, test } from '@playwright/test';
import { withInvitedGroup } from '../fixtures/group-invitations/invited-group';
import { linkSettings } from '../fixtures/group-links/revisions/5e2f0f3f2ad17695/link';

test('RG-0180 Отменить изменение срока действующей ссылки', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false }, async f => {
    await f.invite.close();
    const edit = await linkSettings(page, f.name);
    await expect(edit.current).toHaveText(/^без срока$/i);
    await edit.pencil.click();
    await test.step('1. Выбрать конечный срок из доступных.', () => edit.choose('2 часа'));
    await test.step('2. Нажать «Отменить» в окне редактирования.', async () => {
      await edit.cancel.click();
      await page.goto('/chats');
    });
    await test.step('3. Заново открыть «Доступ по ссылке».', async () => {
      const again = await linkSettings(page, f.name);
      // Ожидание 1: После шага 3 для существующей ссылки по-прежнему указан исходный бессрочный доступ.
      await expect(again.current).toHaveText(/^без срока$/i);
      await expect(again.until).toHaveText(/^без срока$/i);
    });
  });
});
