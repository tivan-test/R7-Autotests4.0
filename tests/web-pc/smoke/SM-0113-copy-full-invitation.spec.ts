// Источник: Ввод ручных tests, строка 9a9a127f-78fd-46d9-b63b-19d4c679cc50
// Редакция: 5c6582a0944b33d94003201126b1874023f7e4556aa827fcceb0385b301fb945
import { withLocalEditor, renderedConditions } from '../fixtures/group-invitations/native-clipboard-editor';
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withInvitedGroup, fullAddress } from '../fixtures/group-invitations/invitation-checks';

test('SM-0113 Скопировать полный текст из окна приглашения', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const conditions = renderedConditions(f.invite.modal);
    const phone = (await conditions.phone.innerText()).trim();
    const expiry = (await conditions.expiry.innerText()).trim();
    const url = await fullAddress(f.invite.link);
    await withLocalEditor(page, async editor => {
      const paste = await editor.copyFresh(() =>
        test.step('1. Нажать значок копирования возле заголовка «Приглашение».', () => f.invite.copy('Приглашение:').click()));
      const actual = await test.step('2. Вставить содержимое буфера в пустой локальный редактор.', () => paste());
      await test.step('3. Сравнить вставленный текст с приглашением в окне.', async () => {
        // Ожидание 1: После шага 3 скопированы имя П1, тема с текущим названием, условие срока действия, полный адрес для вступления и инструкция с тем же добавочным номером.
        const expected = [participantName(1), f.name, expiry, phone];
        expect(expected.every(part => actual.includes(part))).toBe(true);
        expect((actual.match(/https?:\/\/[^\s<>"]+/gu) ?? []).some(token => token === url)).toBe(true);
        expect(phone).toMatch(/\*\d+\*$/);
      });
    });
  });
});
