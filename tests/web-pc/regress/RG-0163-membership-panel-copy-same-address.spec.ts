// Источник: Ввод ручных tests, строка bbf3e1e3-2287-4480-bb56-86a99732d873
// Редакция: ec255b54480eece8ca2bd10d92631286252875be176a3f6e7d708596211c4fc8
import { withLocalEditor } from '../fixtures/group-invitations/native-clipboard-editor';
import { expect, test } from '@playwright/test';
import { withInvitedGroup, accessPanel, fullAddress } from '../fixtures/group-invitations/invited-group';

test('RG-0163 Сравнить адрес и срок приглашения в панели и списке участников', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true }, async f => {
    const info = await f.openOwnerPanel();
    const primary = accessPanel(info);
    const original = await fullAddress(primary.url);
    const initialExpiry = (await primary.expiry.innerText()).trim();
    expect(initialExpiry.length).toBeGreaterThan(0);
    await withLocalEditor(page, async sink => {
      await sink.editor.fill(original + '\n');
      await page.bringToFront();
      await test.step('1. В панели «Информация о группе» прокрутить вниз.', () => primary.address.scrollIntoViewIfNeeded());
      await test.step('2. Нажать «Участники группы».', () => info.getByTestId('action-button-open-room-members').click());
      const member = accessPanel(page.getByTestId('info-panel-details'));
      await test.step('3. В разделе «Ссылка» раскрыть меню.', async () => {
        expect(await fullAddress(member.url) === original).toBe(true);
        await member.address.click();
      });
      await test.step('4. Скопировать ссылку.', () => member.action('copy-link').click());
      await test.step('5. Вставить её во вторую строку редактора.', async () => {
        await sink.editor.press('ControlOrMeta+End');
        await sink.paste();
        // Ожидание 1: После шага 5 оба полных адреса совпадают. В обеих панелях указан одинаковый срок действия.
        await expect.poll(() => sink.editor.inputValue().then(value => value === original + '\n' + original)).toBe(true);
        await expect(member.expiry).toHaveText(initialExpiry);
      });
    });
  });
});
