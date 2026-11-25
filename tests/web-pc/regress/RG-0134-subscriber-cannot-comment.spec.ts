// Источник: Ввод ручных tests, строка a0e14163-8a19-4bdc-bf48-a3b01f5888e5
// Редакция: 0fa712bd6b58b456f2da73b0ffc67dfb65eeffc7a58807f93339064dc4d7fee4
import { expect, test } from '@playwright/test';
import { messageText, openChannel, postBubble, withPublishedChannel } from '../fixtures/channels/published-channel';
import { visiblePayload } from '../fixtures/channels/visible-message-payload';

test('RG-0134 Проверить запрет комментариев', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPublishedChannel(browser, page, testInfo, false, 'TEST_Публикация', async (second, name, text) => {
    await openChannel(second, name);
    const post = postBubble(second, text);
    await expect(post).toBeVisible();
    await test.step('1. Попробовать открыть ввод комментария под этой публикацией.', async () => {
      await post.click({ button: 'right' });
      const menu = second.getByTestId('context-menu').filter({ visible: true });
      await expect(menu).toBeVisible();
      const option = menu.getByText(/^(Обсудить|Комментировать|Открыть обсуждение)$/i);
      const button = post.getByTestId('message-thread');
      const hasOption = await option.isVisible() && await option.isEnabled();
      if (hasOption) await option.click();
      else {
        // Escape is also a shortcut for closing the current chat. Dismiss the menu on empty feed space.
        const history = second.getByTestId('chat-main').getByTestId('messages-list');
        const free = await history.evaluate(el => {
          const { x, y, width, height } = el.getBoundingClientRect();
          for (const left of [8,width - 8,width / 2]) for (const top of [8,height - 8,height / 2]) {
            const hit = document.elementFromPoint(x + left,y + top);
            if (hit && el.contains(hit) && !hit.closest('[data-testid="message"], button, a')) return { x: left,y: top };
          }
          throw Error('Не найдена свободная точка ленты для закрытия контекстного меню.');
        });
        await history.click({ position: free });
        await expect(menu).toBeHidden();
      }
      const hasButton = !hasOption && await button.isVisible() && await button.isEnabled();
      if (hasButton) await button.click();
      const thread = second.getByTestId('chat-main').filter({ has: second.getByRole('heading', { name: 'Обсуждение в ' + name, exact: true }) });
      if (hasOption || hasButton) {
        await expect(thread.getByTestId('message-thread-start')).toBeVisible();
        await expect(messageText(thread, text)).toBeVisible();
      } else {
        await expect(post.getByTestId('message-text')).toBeVisible();
        await expect.poll(() => visiblePayload(post.getByTestId('message-text'), text)).toBe(true);
      }
      // Ожидание 1: После шага 1 добавить комментарий к публикации нельзя.
      const editor = thread.getByTestId('chat-keyboard-input').filter({ visible: true });
      const send = thread.getByTestId('chat-keyboard-send-button').filter({ visible: true });
      await expect.poll(async () => await editor.count() > 0 && await editor.isEditable()).toBe(false);
      await expect.poll(async () => await send.count() > 0 && await send.isEnabled()).toBe(false);
    });
  });
});
