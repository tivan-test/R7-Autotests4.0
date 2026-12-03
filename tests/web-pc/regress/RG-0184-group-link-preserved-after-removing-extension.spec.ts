// Источник: Ввод ручных tests, строка 08122ea1-32b0-4118-8ee5-b0439e04f985
// Редакция: 27957d1b87ce2d708708eef1025be5f089cc81ddebb5e05e64b5a42069bc1de6
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, fullAddress } from '../fixtures/group-invitations/invited-group';
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';
import { removeGroupExtension } from '../fixtures/group-numbers/access-lifecycle';

test('RG-0184 Сохранить прежний адрес ссылки после удаления добавочного номера', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const panel = await f.openOwnerPanel();
    const ui = accessPanel(panel);
    const original = await fullAddress(ui.url);
    await removeGroupExtension(panel);
    await withLocalEditor(page, async sink => {
      const paste = await sink.copyFresh(() => test.step('1. Скопировать ссылку из панели группы.', async () => {
        await ui.address.click();
        await ui.action('copy-link').click();
      }));
      await test.step('2. Сравнить полный адрес с записанным.', async () => {
        // Ожидание 1: После шага 2 ссылка на группу совпадает с адресом до удаления номера.
        expect(await paste() === original).toBe(true);
      });
    });
  });
});
