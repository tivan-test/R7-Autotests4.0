// Источник: Ввод ручных tests, строка 13ec626a-1702-4aa9-8b38-7dcb17197ba2
// Редакция: 892de6d276797da30a83c9ec425acbeec22285a3ae8934c0b1a8129325950bad
import { expect, test } from '@playwright/test';
import { withClosedGroup, controlMessage } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { prepareDetails, openDetails } from '../fixtures/group-reactions/revisions/a27092d9f5b9bdbf/details';

test('RG-0138 Общий счётчик реакций в подробностях сообщения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, {}, async group => {
    const { mine, theirs } = await controlMessage(page, group);
    await prepareDetails(mine, theirs);
    await test.step('1. В меню этого сообщения открыть подробности прочтения, затем список всех реакций.', async () => {
      const view = await openDetails(mine);
      await view.openAll();
      // Ожидание 1: После шага 1 в списке указаны П1 и П2. Общий счётчик равен 2, у 👍 и 🔥 указано по 1.
      await view.exact([1, 2]);
      await expect(view.count).toBeVisible();
      await expect(view.count).toHaveText('2');
      for (const emoji of ['👍','🔥']) {
        const count = view.tab(emoji).getByTestId('message-details-modal-reaction-counter');
        await expect(count).toBeVisible();
        await expect(count).toHaveText('1');
      }
    });
  });
});
