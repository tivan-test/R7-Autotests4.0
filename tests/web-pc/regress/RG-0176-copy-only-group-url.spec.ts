// Источник: Ввод ручных tests, строка 83e70023-f510-4b15-a447-33ab33d869c3
// Редакция: b7cf63bcb662699c39f95d01dfc92380496d57564f72f99152e0b83bb5cbcaf7
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, fullAddress } from '../fixtures/group-invitations/invited-group';
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';

test('RG-0176 Скопировать адрес через это меню', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const panel = await f.openOwnerPanel();
    const ui = accessPanel(panel);
    const url = await fullAddress(ui.url);
    await withLocalEditor(page, async local => {
      const paste = await local.copyFresh(async () => {
        await ui.address.click();
        await test.step('1. Выбрать «Скопировать ссылку».', () => ui.action('copy-link').click());
      });
      await test.step('2. Вставить результат в первую строку редактора.', async () => {
        const pasted = await paste();
        // Ожидание 1: После шага 2 в редактор вставлен только один полный адрес этой группы.
        expect(pasted === url).toBe(true);
      });
    });
  });
});
