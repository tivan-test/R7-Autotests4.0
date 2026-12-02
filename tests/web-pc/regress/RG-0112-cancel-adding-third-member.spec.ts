// Источник: Ввод ручных tests, строка daa1b32e-219a-40e6-8a20-82a5d498495a
// Редакция: cdaecf4d602323a7d1fd10e9528bbbecb78a6b4cea6c23679f560e60c1efa8c3
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName } from '../fixtures/conferences/group';
import { threeInGroup, addMembers, choosePerson, members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0112 Отменить добавление П3 и проверить состав группы у П1', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await threeInGroup(browser, page, testInfo, false, async (_peer, _third, name) => {
    const modal = await addMembers(page, name);
    await choosePerson(modal, thirdName());
    await test.step('1. Выйти из выбора без подтверждения добавления и снова открыть список участников.', async () => {
      await modal.getByRole('button', { name: /^отменить$/i }).click();
      await expect(modal).toBeHidden();
      await page.goto('/chats');
      const list = members(page);
      await list.open(name);
      // Ожидание 1: После шага 1 в группе остались П1 и П2, счётчик равен 2.
      await expect(list.details.getByTestId('room-users-widget-participnat-count')).toHaveText(/^2\s+участника$/i);
      await list.exact([participantName(1), participantName(2)]);
    });
  });
});
