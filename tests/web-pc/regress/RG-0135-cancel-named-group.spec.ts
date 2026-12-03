// Источник: Ввод ручных tests, строка 07619fbb-dce1-49c0-8277-eb8f8072d4b5
// Редакция: e2f60bffa8964bd6e0c60d2ab49511f65da50b8e81c4eb6dc73d743a36a00482
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { groupTile } from '../fixtures/conferences/group';
import { loadedChats } from '../fixtures/chat-list/loaded-chats';

test('RG-0135 Отменить заполненную форму без создания группы', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page,testInfo, async f => {
    const name = 'TEST_Отмена_'+crypto.randomUUID();
    await expect(groupTile(page,name)).toHaveCount(0); await f.name.fill(name);
    await test.step('1. Нажать «Отменить».', async () => {
      await f.form.getByRole('button',{name:/^отменить$/i}).click();
      // Ожидание 1: После шага 1 форма закрыта.
      await expect(f.form).toBeHidden();
    });
    await test.step('2. Открыть «Чаты».', async () => {
      const confirmGroupSearch = await loadedChats(page, name);
      await confirmGroupSearch();
      // Ожидание 2: После шага 2 в списке чатов отсутствует группа с подготовленным названием.
      await expect(groupTile(page,name)).toHaveCount(0);
    });
  });
});
