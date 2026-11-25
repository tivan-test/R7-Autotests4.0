// Источник: Ввод ручных tests, строка dbee0586-2c4a-4298-9df6-a96671fba0f9
// Редакция: 1a17d4b47f10d33d965afb0c9385a2d296a5d192b0e28ab1697c444a841609a2
import { expect, test } from '@playwright/test';
import { withClosedGroup, menuRemove, removalDialog } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { groupTile, openGroup } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';

test('SM-0103 Отменить удаление закрытой группы владельцем', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, {}, async group => {
    const remove = await menuRemove(page, group.name), dialog = removalDialog(page);
    await test.step('1. Нажать «Удалить».', () => remove.click());
    await test.step('2. В окне «Вы действительно хотите удалить группу?» нажать «Отменить».', async () => { await dialog.getByRole('button', { name: /^отменить$/i }).click(); await expect(dialog).toBeHidden(); });
    await test.step('3. Открыть эту группу из списка чатов.', async () => {
      await openGroup(page, group.name);
      // Ожидание 1: После шага 3 П1 снова видит переписку той же группы под исходным названием.
      await expect(chatHeader(page)).toHaveText(group.name);
      await expect(page.getByTestId('messages-list')).toBeVisible();
      await expect(groupTile(page, group.name)).toHaveAttribute('data-state', 'active');
    });
  });
});
