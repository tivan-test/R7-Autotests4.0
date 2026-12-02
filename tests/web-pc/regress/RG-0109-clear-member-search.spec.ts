// Источник: Ввод ручных tests, строка 93db375f-920f-46b6-bca4-a0869c98ef90
// Редакция: 323e7887ced4e930816e62b177261c4efafd6a34cd0136b6a2be8fafb208ac06
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0109 Возврат полного списка участников после очистки поиска', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const p1 = participantName(1), p2 = participantName(2);
    expect([p1, p2]).toEqual(['Первый Авто Тестович', 'Второй Авто Тестович']);
    const list = members(peer);
    await list.open(name);
    await list.input.fill(p1);
    await list.exact([p1]);
    await test.step('1. Очистить поле поиска участников.', async () => {
      await list.details.getByTestId('chat-sidebar-room-members-search-clear-button').click();
      // Ожидание 1: После шага 1 в списке снова две строки. Видны «Первый Авто Тестович» и «Второй Авто Тестович».
      await expect(list.input).toHaveValue('');
      await list.exact([p1, p2]);
      for (const user of [p1, p2]) await expect(list.names.filter({ hasText: user })).toBeVisible();
    });
  });
});
