// Источник: Ввод ручных tests, строка cae331de-185a-486f-a8fa-c347369ec454
// Редакция: ef8676ecef5451e3971915c0230fbc3f97a003d725907b9af84193b689b03898
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';
import { expect, test } from '@playwright/test';
import { withInvitedGroup, fullAddress } from '../fixtures/group-invitations/invited-group';

test('SM-0114 Скопировать полный адрес из окна приглашения', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const url = await fullAddress(f.invite.link);
    await withLocalEditor(page, async editor => {
      const paste = await editor.copyFresh(() =>
        test.step('1. Нажать второй значок копирования — напротив «Ссылка».', () => f.invite.copy('Ссылка:').click()));
      const actual = await test.step('2. Вставить содержимое буфера в пустой локальный редактор.', () => paste());
      await test.step('3. Сравнить вставленный адрес с адресом в тексте приглашения.', async () => {
        // Ожидание 1: После шага 3 вставлен только полный адрес вступления в эту группу. Он совпадает с адресом в приглашении и не обрывается многоточием.
        expect(actual === url).toBe(true);
        expect(/…|\.\.\./.test(actual)).toBe(false);
      });
    });
  });
});
