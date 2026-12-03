// Источник: Ввод ручных tests, строка 592df2d9-9c58-4525-8829-ab8dd3e03a9a
// Редакция: 7b1185678edcd11ad99c414c5bcfce3e0925aaeed9d443c2cdfad305d43aa2c7
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';
import { requests } from '../fixtures/group-members/access';

test('RG-0173 Проверить очередь и состав группы у владельца после отказа П3', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, true, async f => {
    await f.submit();
    await f.selectRequest();
    await f.decide(false);
    await test.step('1. На П1 проверить заявки и состав группы.', async () => {
      const rows = await requests(page, f.name, { expectedCount: 0 });
      // Ожидание 1: После шага 1 в ожидающих заявках П3 отсутствует, в группе остались П1 и П2.
      await expect(page.getByTestId('info-panel-details').getByTestId('access-requests-panel')
        .getByTestId('empty-access-requests-list')).toBeVisible();
      await expect(rows.third).toHaveCount(0);
      await page.goto('/chats');
      const list = members(page);
      await list.open(f.name);
      await list.exact([participantName(1), participantName(2)]);
    });
  });
});
