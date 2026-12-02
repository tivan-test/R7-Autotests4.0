// Источник: Ввод ручных tests, строка c8c9848c-f6df-4a0a-838f-b051c51877a0
// Редакция: e80f830cb234351de0eafe1cf67e3238c668808bd5d023c72f0ae011bda3d5af
import { expect, test } from '@playwright/test';
import { controls } from '../fixtures/member-selection/participant-controls';
import { withCreatedGroup, closeOptionalInvite } from '../fixtures/creation-options/group-creation';
import { groupTile } from '../fixtures/conferences/group';
import { withPair } from '../fixtures/calls-and-stickers/call';

test('RG-0272 Увидеть группу у П2 после снятия выбора П3 в мастере', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    const second = 'Второй Авто Тестович', third = 'Третий Авто Тестович';
    await withCreatedGroup(page,testInfo,false,[second],async (f,name,submit) => {
      await f.members();
      await f.select(second);
      await f.select(third);
      const ui = controls(page,f.form);
      await ui.selection([second,third]);
      await ui.chip(third).getByRole('button').click();
      await ui.selection([second]);
      await submit(f.create);
      await closeOptionalInvite(page);
      await test.step('1. На П2 открыть «Чаты».', () => peer.goto('/chats'));
      await test.step('2. Найти группу по записанному названию.', async () => {
        const tile = groupTile(peer,name);
        // Ожидание 1: После шага 2 у П2 видна строка группы с записанным названием.
        await expect(tile).toBeVisible();
        await expect(tile.getByTestId('chat-name')).toHaveText(name);
      });
    });
  });
});
