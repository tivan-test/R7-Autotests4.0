// Источник: Ввод ручных tests, строка 5656679f-3a05-414b-9e4e-cd7545ae7fe4
// Редакция: 8aea239f9546f3c035141ba3bdef7cc98406c83a8c77dc5b742d02ffa5926bfe
import { expect, test } from '@playwright/test';
import { messageIds } from '../fixtures/chat-dialogs/empty-draft';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0227 Добавить 😀 в пустой черновик', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, '', async f => {
    await test.step('1. В сетке нажать на улыбающееся лицо 😀.', () => f.choose('😀'));
    await test.step('2. Посмотреть поле ввода и последнее сообщение в чате до нажатия отправки.', async () => {
      // Ожидание 1: После шага 2 в поле ввода виден выбранный 😀. В истории ещё нет нового сообщения с этим смайликом.
      await expect(f.chat.input).toHaveText('😀');
      expect(await messageIds(f.chat)).toEqual(f.before);
    });
  });
});
