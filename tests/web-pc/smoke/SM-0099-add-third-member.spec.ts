// Источник: Ввод ручных tests, строка a9739273-ce5b-4bc3-9def-8b38be7eb4fb
// Редакция: 508db31f32355e18a1fe4594db7cd54da0e3961254bcc6a4c46b18d29c87915c
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName } from '../fixtures/conferences/group';
import { groupTile } from '../fixtures/conferences/group';
import { threeInGroup, addMembers, choosePerson, members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('SM-0099 Открыть группу у добавленного П3', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await threeInGroup(browser, page, testInfo, false, async (_peer, third, name) => {
    await expect(groupTile(third, name)).toHaveCount(0);
    const modal = await addMembers(page, name);
    const row = await test.step('1. Найти тестовый аккаунт П3.', () => choosePerson(modal, thirdName(), false));
    await test.step('2. Выбрать только П3.', async () => {
      await row.click();
      await expect(row).toHaveAttribute('data-state', 'checked');
      const chips = modal.getByTestId('chip-item');
      await expect(chips).toHaveCount(1);
      await expect(chips.getByText(thirdName(), { exact: true })).toBeVisible();
    });
    await test.step('3. Подтвердить добавление.', async () => {
      await modal.getByRole('button', { name: /^сохранить$/i }).click();
      await expect(modal).toBeHidden();
    });
    await test.step('4. На П3 открыть эту группу.', async () => {
      const tile = groupTile(third, name);
      await tile.click();
      await expect(tile).toHaveAttribute('data-state', 'active');
    });
    await test.step('5. Открыть список её участников.', async () => {
      const list = members(third);
      await list.open(name);
      // Ожидание 1: После шага 5 П3 видит группу с заданным названием и список из П1, П2 и П3.
      await expect(groupTile(third, name)).toBeVisible();
      await list.exact([participantName(1), participantName(2), thirdName()]);
      await testInfo.attach('SM-0099-P3-members', {
        body: await third.screenshot(), contentType: 'image/png',
      });
    });
  }, { requireExtensionNumberControl: true });
});
