// Источник: Ввод ручных tests, строка ed579003-fc29-43f6-b441-ac5fdf88b59d
// Редакция: 017363b71fda7c3daaa2b4465e1d05414bea70639f47990cee899b699d5c0850
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, extensionDigits } from '../fixtures/group-invitations/invitation-checks';

test('RG-0160 Проверить реквизиты группы только с добавочным номером', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: false, extension: true }, async f => {
    if (await f.invite.modal.isVisible()) await f.invite.close();
    const info = await test.step('1. Открыть панель «Информация о группе».', () => f.openOwnerPanel());
    const ui = accessPanel(info);
    await test.step('2. Прокрутить ниже списка вложений.', async () => {
      await ui.number.scrollIntoViewIfNeeded();
      // Ожидание 1: После шага 2 в панели указан выделенный добавочный номер. Ссылки для вступления в группу нет.
      await expect(ui.digits).toBeInViewport();
      expect(await extensionDigits(ui.digits)).toMatch(/^(?=\d*[1-9])\d+$/);
      await expect(ui.address).toHaveCount(0);
    });
  });
});
