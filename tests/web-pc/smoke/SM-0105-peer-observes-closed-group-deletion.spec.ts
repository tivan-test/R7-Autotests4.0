// Источник: Ввод ручных tests, строка 4de35458-f9a6-438b-97d7-641dfa86fc71
// Редакция: e5a4a0f104784706082668ba0c5cfae14f9001f288aa3759a066ea29010a7f8c
import { expect, test } from '@playwright/test';
import { withClosedGroup, menuRemove } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { groupTile } from '../fixtures/conferences/group';

test('SM-0105 После удаления владельцем группа исчезает у участника', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, {}, async group => {
    await expect(groupTile(group.peer, group.name)).toBeVisible();
    await (await menuRemove(page, group.name)).click();
    await group.confirmRemoval();
    await expect(groupTile(group.peer, group.name)).toHaveCount(0);
    await test.step('1. На П2 открыть «Чаты».', async () => { await group.peer.goto('/chats'); await expect(group.peer.getByTestId('chats-list')).toBeVisible(); });
    await test.step('2. Проверить список по записанному названию.', async () => {
      // Ожидание 1: После шага 2 в списке П2 отсутствует группа, которая была видна ему до удаления.
      await expect(groupTile(group.peer, group.name)).toHaveCount(0);
    });
  });
});
