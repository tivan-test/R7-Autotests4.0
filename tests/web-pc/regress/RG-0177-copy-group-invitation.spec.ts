// Источник: Ввод ручных tests, строка 82976e27-ccef-49dd-838b-245ed962c06b
// Редакция: 19797b08320e0844cbc331d473d99695629c4054d57de38dc34e5dcec0288201
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, fullAddress } from '../fixtures/group-invitations/invited-group';
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';

test('RG-0177 Скопировать приглашение через это меню', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const panel = await f.openOwnerPanel();
    const ui = accessPanel(panel);
    const url = await fullAddress(ui.url);
    await withLocalEditor(page, async local => {
      const paste = await local.copyFresh(async () => {
        await ui.address.click();
        await test.step('1. Выбрать «Скопировать приглашение».', () => ui.action('copy-invitation').click());
      });
      await test.step('2. Вставить результат в редактор.', async () => {
        const pasted = await paste();
        // Ожидание 1: После шага 2 в тексте приглашения есть название группы и тот же полный адрес.
        expect(pasted).toContain(f.name);
        expect((pasted.match(/https?:\/\/[^\s<>"]+/gu) ?? []).some(token => token === url)).toBe(true);
      });
    });
  });
});
