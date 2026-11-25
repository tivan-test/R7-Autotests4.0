// Источник: Ввод ручных tests, строка 9cb9f7a5-e82f-4559-8d72-c637276f0265
// Редакция: 819fcdb8e1d3104219e3f990b3ae7994424c7dc079097aa359e78237df55a21b
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, withLocalEditor } from '../fixtures/group-invitations/invitation-checks';

test('RG-0162 Открыть меню ссылки и проверить состав пунктов', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const ui = accessPanel(await f.openOwnerPanel());
    await withLocalEditor(page, async () => {
      await test.step('1. Прокрутить до строки ссылки для вступления и раскрыть её стрелкой.', async () => {
        await ui.address.scrollIntoViewIfNeeded();
        await ui.address.click();
        // Ожидание 1: После шага 1 доступны «Скопировать ссылку», «Скопировать приглашение» и «Удалить ссылку».
        for (const action of ['copy-link', 'copy-invitation', 'delete-link']) {
          await expect(ui.action(action)).toBeVisible();
          await expect(ui.action(action)).toBeEnabled();
        }
        await expect(ui.action('copy-link')).toHaveText('Скопировать ссылку');
        await expect(ui.action('copy-invitation')).toHaveText('Скопировать приглашение');
        await expect(ui.action('delete-link')).toHaveText('Удалить ссылку');
      });
    });
  });
});
