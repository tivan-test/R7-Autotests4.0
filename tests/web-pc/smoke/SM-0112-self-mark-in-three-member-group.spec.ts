// Источник: Ввод ручных tests, строка 619245db-9616-4ae4-912b-ab007072b2df
// Редакция: 2de1469ad76bd9fc207cf22a94eb90022f8251c02bf686ddeec1775ecff567fb
import { expect, test } from '@playwright/test';
import { withThree } from '../fixtures/group-permissions/group-access';
import { ownedGroup, openGroup, infoPanel, thirdName } from '../fixtures/conferences/group';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withTestCleanup } from '../fixtures/chat';

test('SM-0112 Увидеть пометку «(Я)» у собственного имени в списке участников', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withThree(browser, page, async (second, third) => {
    const group = ownedGroup(page, { hands: false });
    await withTestCleanup({ page, testInfo, cleanup: () => group.remove() }, async () => {
      await group.create();
      await group.confirmMembers(second);
      await test.step('1. На П2 и затем на П3 открыть одноимённый чат и его список участников.', async () => {
        for (const [member, own] of [[second, participantName(2)], [third, thirdName()]] as const) {
          await member.goto('/chats');
          await openGroup(member, group.name);
          const panel = await infoPanel(member, group.name);
          await panel.getByTestId('action-button-open-room-members').click();
          // Ожидание 1: После шага 1 каждый видит ту же тройку, а отметка текущего пользователя «(Я)» стоит возле его собственного имени.
          const names = member.getByTestId('info-panel-details').getByTestId('participant-title');
          await expect(names).toHaveCount(3);
          const visibleNames = names.filter({ visible: true });
          await expect.poll(async () => {
            const titles = await visibleNames.allInnerTexts();
            const normalized = titles.map(title => title.replace(/\(я\)/gi, '').trim());
            const markerOwners = titles.flatMap((title, index) =>
              Array.from(title.matchAll(/\(я\)/gi), () => normalized[index]));
            return { roster: normalized.sort(), markerOwners };
          }).toEqual({ roster: [participantName(1), participantName(2), thirdName()].sort(), markerOwners: [own] });
        }
      });
    });
  });
});
