// Источник: Ввод ручных tests, строка 4218127c-27a1-4df5-a6ec-1aea521f5cbc
// Редакция: d7d0c594166c54b6e7d04b5b293e3b1b1e2e1eeaac5009a3f95d6fab35efd70d
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withInvitedGroup, accessPanel, extensionDigits } from '../fixtures/group-invitations/invited-group';
import { revokeGroupLink } from '../fixtures/group-numbers/access-lifecycle';

test('RG-0186 После отзыва ссылки проверить номер и состав группы', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: true, third: true }, async f => {
    const initial = await f.openOwnerPanel();
    const digits = await extensionDigits(accessPanel(initial).digits);
    const old = await revokeGroupLink(initial);
    await f.third!.goto(old);
    await expect(f.third!.getByText('Ссылка не найдена', { exact: true })).toBeVisible();
    await test.step('1. На П1 снова открыть панель и список участников.', async () => {
      const panel = await f.openOwnerPanel();
      const ui = accessPanel(panel);
      // Ожидание 1: После шага 1 добавочный номер прежний, в группе остаются только П1 и П2, удалённая ссылка отсутствует.
      expect(await extensionDigits(ui.digits) === digits).toBe(true);
      await expect(ui.address).toHaveCount(0);
      await panel.getByTestId('action-button-open-room-members').click();
      const names = page.getByTestId('info-panel-details').getByTestId('participant-title');
      await expect(names).toHaveCount(2);
      await expect.poll(() => names.allInnerTexts().then(items => items.map(t => t.replace(/^\s*\(я\)\s*/i, '').trim()).sort())).toEqual([participantName(1), participantName(2)].sort());
    });
  });
});
