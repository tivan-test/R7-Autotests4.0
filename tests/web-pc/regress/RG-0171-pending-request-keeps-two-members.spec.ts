// Источник: Ввод ручных tests, строка 671c25ba-0496-4722-944c-9144a9587e25
// Редакция: 2d329eb730c3c7088e298a181d145bf220eff4ea7fbe765e9457424697098623
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName } from '../fixtures/conferences/group';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';
import { requests } from '../fixtures/group-members/access';

test('RG-0171 Увидеть у владельца одну ожидающую заявку от П3', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, true, async f => {
    await f.submit();
    await f.selectRequest();
    const pending = await test.step('1. На П1 открыть поступившие заявки этой группы.', async () => {
      const rows = await requests(page, f.name);
      await expect(rows.rows).toHaveCount(1);
      await expect(rows.third).toHaveCount(1);
      return rows.third.innerText();
    });
    await test.step('2. Проверить её участников.', async () => {
      await page.goto('/chats');
      const list = members(page);
      await list.open(f.name);
      // Ожидание 1: После шага 2 от П3 видна одна заявка, в составе по-прежнему только П1 и П2.
      expect(pending).toContain(thirdName());
      await list.exact([participantName(1), participantName(2)]);
    });
  });
});
