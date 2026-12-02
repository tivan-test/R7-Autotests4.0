// Источник: Ввод ручных tests, строка e7f2409b-a7d8-4932-b9a8-548934759929
// Редакция: 2be672b34970fb033a120bd4dfd86eee93e88a5f15c938a711560a787b81adcc
import { expect, test } from '@playwright/test';
import { openChannel, postBubble, withPublishedChannel } from '../fixtures/channels/published-channel';

test('RG-0057 Проверить реакцию при отключённых обсуждениях', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, false, 'TEST_Публикация', async (second, name, text) => {
    await openChannel(second, name);
    const target = postBubble(second, text);
    const ownerPost = postBubble(page, text);
    const icon = '👍';
    const local = target.getByRole('button').filter({ hasText: icon });
    const remote = ownerPost.getByRole('button').filter({ hasText: icon });
    await expect(target.getByTestId('message-thread')).toBeHidden();
    await expect(local).toHaveCount(0);
    await expect(remote).toHaveCount(0);
    await test.step('1. Поставить реакцию на публикацию и на П1 посмотреть эту запись.', async () => {
      await target.getByTestId('message-bubble').click({ button: 'right' });
      const menu = second.getByTestId('context-menu').filter({ visible: true });
      await expect(menu).toBeVisible();
      // The reactions list is beside the actions menu in MessageToolsPart.
      const palette = second.getByRole('list').filter({has:second.getByRole('button',{name:icon,exact:true}),visible:true});
      await palette.getByRole('button',{name:icon,exact:true}).click();
      await expect(local).toHaveClass(/mine__/);
      // Ожидание 1: После шага 1 реакция П2 видна на публикации у П1.
      await expect(remote).toBeVisible();
      await expect(remote).toContainText(icon);
      await expect(remote.getByText('1', { exact: true })).toBeVisible();
      await expect(remote).not.toHaveClass(/mine__/);
    });
  });
});
