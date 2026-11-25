// Источник: Ввод ручных tests, строка 1e64ce5b-bbeb-4d2a-a603-d784636ae4ce
// Редакция: b73f8f8408533591d49de9a78e22526a96826e53fbfcf62d9d95361f3db34341
import { expect, test } from '@playwright/test';
import { withClosedGroup, menuRemove } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { groupTile } from '../fixtures/conferences/group';

test('SM-0104 После подтверждения удаления группа исчезает у владельца', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, {}, async group => {
    const remove = await menuRemove(page, group.name);
    await test.step('1. Выбрать «Удалить». В окне подтверждения нажать «Да».', async () => { await remove.click(); await group.confirmRemoval(); });
    await test.step('2. Посмотреть список чатов П1.', async () => {
      // Ожидание 1: После шага 2 строка группы с записанным названием исчезла из списка П1.
      await expect(page.getByTestId('chats-list')).toBeVisible();
      await expect(groupTile(page, group.name)).toHaveCount(0);
    });
  });
});
