// Источник: Ввод ручных tests, строка a98fdf1c-b1bb-4da1-a36c-05f4b8737309
// Редакция: b408ab676a6f6f1ce02cf767c43c1fc76a23b44545953f7892399b384f188c77
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, extensionDigits } from '../fixtures/group-invitations/invited-group';

test('RG-0164 Скопировать добавочный номер из панели группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const ui = accessPanel(await f.openOwnerPanel());
    const digits = await extensionDigits(ui.digits);
    await withLocalEditor(page, async sink => {
      const paste = await sink.copyFresh(async () => {
        await test.step('1. Открыть меню номера.', () => ui.number.click());
        await test.step('2. Выбрать «Скопировать доб. Номер».', () => ui.action('COPY_EXT_NUMBER').click());
      });
      await test.step('3. Вставить результат в редактор.', async () => {
        const text = await paste();
        // Ожидание 1: После шага 3 вставлен только добавочный номер. Все цифры совпадают с номером в панели.
        expect(text === digits).toBe(true);
        expect(text).toMatch(/^\d+$/);
      });
    });
  });
});
