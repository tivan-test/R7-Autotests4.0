// Источник: Ввод ручных tests, строка 7e32f2b1-7244-4a6c-b6db-694624635913
// Редакция: d9122795812fd6e5097a14935e3d5f804e4c88015d5512ae688bd5d9c6c279f2
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { listTile } from '../fixtures/chat-list/group-list';

test('RG-0282 Открепление группы в списке чатов', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser,page,testInfo,async (_peer,name) => {
    const own = listTile(page,name);
    await expect(own.pin).toBeHidden();
    await own.showMenu();
    await own.pinGroup();
    await own.showMenu();
    await test.step('1. Выбрать «Открепить».', () => own.item('Открепить').click());
    await test.step('2. Если приложение запросит подтверждение, подтвердить.', async () => {
      const modal = page.getByTestId('modal').filter({ hasText: /открепить/i, visible: true });
      await expect.poll(async () => await modal.isVisible() || !(await own.pin.isVisible())).toBe(true);
      if (await modal.isVisible()) await modal.getByRole('button', { name: /^(открепить|да)$/i }).click();
    });
    await test.step('3. Посмотреть строку этой группы.', async () => {
      // Ожидание 1: После шага 3 группа остаётся в «Чатах», значок закрепления исчез.
      await expect(own.tile.getByTestId('chat-name')).toHaveText(name);
      await expect(own.tile).toBeVisible();
      await expect(own.pin).toBeHidden();
    });
  });
});
