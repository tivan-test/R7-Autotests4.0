// Источник: Ввод ручных tests, строка 5185be9e-d731-424e-ba7d-7f2a5911cddf
// Редакция: b62b7e15bc32b792293afe4f9bfca42eab74f2c7e7e298404d6c40bd862114c7
import { expect, test } from '@playwright/test';
import { withClosedGroup, controlMessage } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { prepareDetails, openDetails } from '../fixtures/group-reactions/revisions/a27092d9f5b9bdbf/details';

test('RG-0139 Отфильтровать авторов реакций в подробностях сообщения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, {}, async group => {
    const { mine, theirs } = await controlMessage(page, group);
    await prepareDetails(mine, theirs);
    const view = await openDetails(mine);
    await test.step('1. По очереди открыть каждую вкладку реакции.', async () => {
      for (const [emoji, actor] of [['👍', 1], ['🔥', 2]] as const) {
        await view.tab(emoji).click();
        await expect(view.tab(emoji)).toHaveAttribute('data-state', 'active');
        await view.exact([actor]);
      }
    });
    await test.step('2. Посмотреть список авторов.', async () => {
      // Ожидание 1: После шага 2 на вкладке 👍 указан только П1. На вкладке 🔥 указан только П2.
      await expect(view.tab('🔥')).toHaveAttribute('data-state', 'active');
      await view.exact([2]);
      await view.tab('👍').click();
      await view.exact([1]);
    });
  });
});
