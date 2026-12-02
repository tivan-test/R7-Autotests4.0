// Источник: Ввод ручных tests, строка d458ab05-8235-41b9-877d-6ec6d09669ba
// Редакция: 72bf710ff00a37b61e53001a9bb05b3be62154fa440743665abf8969d4f59cb3
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, fullAddress } from '../fixtures/group-invitations/invited-group';

test('RG-0175 Увидеть в информации группы только ссылку из приглашения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false }, async f => {
    const url = await fullAddress(f.invite.link);
    await f.invite.close();
    const panel = await test.step('1. Открыть панель «Информация о группе».', () => f.openOwnerPanel());
    const ui = accessPanel(panel);
    await test.step('2. Прокрутить ниже списка вложений.', async () => {
      await ui.address.scrollIntoViewIfNeeded();
      // Ожидание 1: После шага 2 в панели видна ссылка этой группы, строка с выделенным добавочным номером отсутствует.
      await expect(ui.url).toBeVisible();
      expect((await fullAddress(ui.url)) === url).toBe(true);
      await expect(ui.number).toBeHidden();
    });
  });
});
