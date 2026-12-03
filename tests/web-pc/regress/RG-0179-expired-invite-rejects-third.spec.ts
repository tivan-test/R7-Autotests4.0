// Источник: Ввод ручных tests, строка 64612c63-6e2f-4b10-8223-67c952e117df
// Редакция: d121f8536aef6f1b76124fb2beb0bc3032f37586627a3a7c73a335d50d253b3b
import { expect, test } from '@playwright/test';
import { withPreparedExpiration } from '../fixtures/group-links/expiry-state';
import type { Page } from '@playwright/test';
import { groupTile, openGroup } from '../fixtures/conferences/group';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';
import { expectNeutralChat, expectPrivateHistoryHidden } from '../fixtures/group-links/expired-access';

test('RG-0179 Проверить доступ П3 по истёкшей ссылке', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  async function check(guest: Page, name: string, url: string, deadline: number, controlText: string) {
    const standOrigin = new URL(process.env.BASE_URL!).origin;
    await test.step('1. На П1 открыть группу.', async () => {
      await openGroup(page, name);
      await expect(groupTile(page, name)).toHaveAttribute('data-state', 'active');
    });
    await test.step('2. Сверить показанный срок либо ранее записанную дату окончания с текущим временем.', async () => {
      const response = await page.reload();
      const serverTime = Date.parse(await response?.headerValue('date') ?? '');
      expect(Number.isFinite(serverTime), 'Стенд подтвердил текущее время').toBe(true);
      expect(serverTime).toBeGreaterThan(deadline);
    });
    const captureGuest = () => guest.screenshot({ timeout: 2000 }).then(body =>
      testInfo.attach('expired-invite-P3-before-cleanup', { body, contentType: 'image/png' }));
    try {
      await test.step('3. В отдельном профиле под П3 открыть сохранённый адрес.', async () => {
        await expectNeutralChat(guest, standOrigin);
        try { await guest.goto(url); } catch { throw Error('П3 не смог открыть сохранённую ссылку.'); }
      });
      await test.step('4. На П3 посмотреть, доступен ли чат, затем на П1 открыть список участников.', async () => {
        // Ожидание 1: После шага 4 истёкшая ссылка не открывает переписку П3 и не добавляет его в группу. В составе остаются П1 и П2.
        await expect(guest.getByText(/Ссылка не найдена|Срок действия ссылки ист[её]к/i)).toBeVisible();
        await expect(guest.getByRole('button', { name: /^вступить$/i })).toBeHidden();
        await expect(groupTile(guest, name)).toHaveCount(0);
        await expectNeutralChat(guest, standOrigin);
        await expectPrivateHistoryHidden(guest, controlText);
        const list = members(page);
        await list.open(name);
        await list.exact([participantName(1), participantName(2)]);
        await expectPrivateHistoryHidden(guest, controlText);
        await expectNeutralChat(guest, standOrigin);
      });
      await captureGuest();
    } catch (error) {
      try { await captureGuest(); } catch { /* Preserve the original access or artifact failure. */ }
      throw error;
    }
  }
  await withPreparedExpiration(browser, page, testInfo, f =>
    check(f.third, f.name, f.url, f.deadline, f.controlText));
});
