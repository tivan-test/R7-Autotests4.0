// Источник: Ввод ручных tests, строка fbf18f25-885e-4524-a039-983729f63202
// Редакция: 107b17e967c857059c662c6748d32b4f806c701dcac7d3f4aad18283ea2b809c
import { expect, test } from '@playwright/test';
import { withRoleGroup } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { groupTile,openGroup } from '../fixtures/conferences/group';
import { loadedChats } from '../fixtures/chat-list/loaded-chats';

test('RG-0150 Проверить отсутствие группы у снятого с выбора П3', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withRoleGroup(page,browser,testInfo,true,async ({name,second,third,submit}) => {
    await submit(); await openGroup(second,name);
    const confirmGroupSearch = await test.step('1. На П3 открыть «Чаты».', () => loadedChats(third, name));
    await test.step('2. Проверить список по тому же названию.', async () => {
      await confirmGroupSearch();
      // Ожидание 1: После шага 2 в списке чатов П3 эта группа отсутствует.
      await expect(groupTile(third,name)).toBeHidden(); await expect(groupTile(third,name)).toHaveCount(0);
    });
  });
});
