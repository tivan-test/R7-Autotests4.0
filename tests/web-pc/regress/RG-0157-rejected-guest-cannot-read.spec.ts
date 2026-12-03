// Источник: Ввод ручных tests, строка 0d93fbef-e070-44ad-80af-665e8664fd2f
// Редакция: 9f869834a172e9dec04e9dd24a80e5e540caf59fc7c11332a7718c56b6a954c2
import { expect, test } from '@playwright/test';
import { loadedChats } from '../fixtures/chat-list/loaded-chats';
import { groupTile } from '../fixtures/conferences/group';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';

test('RG-0157 Проверить отсутствие доступа у П3 после отказа в заявке', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, true, async f => {
    await f.submit();
    await f.selectRequest();
    await test.step('1. В заявках группы на П1 выбрать заявку «Третий Авто Тестович» и отклонить её.', () => f.decide(false));
    await test.step('2. На П3 проверить список чатов.', async () => {
      const confirmGroupSearch = await loadedChats(f.guest, f.name);
      await confirmGroupSearch();
      await expect(groupTile(f.guest, f.name)).toHaveCount(0);
    });
    await test.step('3. Открыть приглашение повторно.', async () => {
      const confirmGroupSearch = await loadedChats(f.guest, f.name, f.url);
      // Ожидание 1: После шага 3 чат не появился в списке П3, прежняя заявка не даёт ему доступа к переписке.
      await expect(f.ui.modal).toBeVisible();
      await expect(f.ui.pending).toBeHidden();
      await expect(f.guest.getByTestId('messages-list').getByTestId('message-text').filter({ hasText:f.text })).toBeHidden();
      await expect(groupTile(f.guest, f.name)).toHaveCount(0);
      await f.ui.modal.getByRole('button', { name: 'Отменить', exact: true }).click();
      await expect(f.ui.modal).toBeHidden();
      await confirmGroupSearch();
      await expect(groupTile(f.guest, f.name)).toHaveCount(0);
    });
  });
});
