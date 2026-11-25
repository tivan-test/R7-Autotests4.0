// Источник: Ввод ручных tests, строка 1e35dceb-f4b7-42e0-9626-c3c57c24a739
// Редакция: 7bb2e9e18310136bb8e2ec9156d381e632ab05b68828dd2243761ed922fc4304
import { expect, test } from '@playwright/test';
import { messageIds } from '../fixtures/chat-dialogs/empty-draft';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0229 Удалить один смайлик клавишей Backspace, сохранив текст', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, 'TEST_', async f => {
    await f.choose('😀');
    await expect(f.chat.input).toHaveText('TEST_😀');
    await test.step('1. Поставить курсор сразу после 😀.', () => f.chat.input.press('End'));
    await test.step('2. Нажать Backspace один раз.', () => f.chat.input.press('Backspace'));
    await test.step('3. Проверить оставшийся текст и конец переписки.', async () => {
      // Ожидание 1: После шага 3 в поле осталось TEST_. Смайлик исчез целиком, нового сообщения в истории нет.
      await expect(f.chat.input).toHaveText('TEST_');
      expect(await messageIds(f.chat)).toEqual(f.before);
    });
  });
});
