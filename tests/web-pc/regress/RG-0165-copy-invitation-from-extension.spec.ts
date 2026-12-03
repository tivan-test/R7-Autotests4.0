// Источник: Ввод ручных tests, строка d58088cd-c044-4071-acee-159ed606b87e
// Редакция: d195d983c1fffaed1a4e8d30446ac84a2ca9023c9257e2439e83dbba792f2600
import { withLocalEditor, renderedConditions } from '../fixtures/group-invitations/native-clipboard-editor';
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withInvitedGroup, accessPanel, extensionDigits, fullAddress } from '../fixtures/group-invitations/invitation-checks';

test('RG-0165 Скопировать приглашение из меню добавочного номера', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const conditions = renderedConditions(f.invite.modal);
    const expiry = (await conditions.expiry.innerText()).trim();
    const phone = (await conditions.phone.innerText()).trim();
    const ui = accessPanel(await f.openOwnerPanel());
    const digits = await extensionDigits(ui.digits);
    const url = await fullAddress(ui.url);
    await withLocalEditor(page, async sink => {
      const paste = await sink.copyFresh(async () => {
        await ui.number.click();
        await test.step('1. Выбрать «Скопировать приглашение».', () => ui.action('COPY_INVITATION').click());
      });
      await test.step('2. Вставить содержимое в редактор.', async () => {
        const text = await paste();
        // Ожидание 1: После шага 2 вставлен полный текст приглашения в текущую группу. В нём указаны её название и добавочный номер из панели.
        expect([participantName(1), f.name, expiry, phone].every(part => text.includes(part))).toBe(true);
        expect((text.match(/https?:\/\/[^\s<>"]+/gu) ?? []).some(token => token === url)).toBe(true);
        expect(phone.endsWith('*' + digits + '*')).toBe(true);
        expect(/приглашает|приглашение/i.test(text)).toBe(true);
      });
    });
  });
});
