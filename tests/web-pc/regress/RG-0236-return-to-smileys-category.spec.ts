// Источник: Ввод ручных tests, строка a6864268-9fc9-4094-a2e4-2f4ae68cea3e
// Редакция: 33aeb1365e6367e1adf4c3bcf99089dee20eb696403d2d76eddf5c87b76eda11
import { expect, test } from '@playwright/test';
import { closePanel, withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0236 Вернуться к смайликам категории лиц и эмоций', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, '', async f => {
    // Техдолг: .ui-kit-icon__emoji-animals-nature-icon; проверен: уникален и работает; категория животных в полосе.
    await f.picker.root.locator('.ui-kit-icon__emoji-animals-nature-icon').click();
    await expect(f.picker.root.getByText('Animals & Nature', { exact: true })).toBeInViewport();
    await expect(f.picker.root.getByRole('button',{ name:'🐶',exact:true })).toBeInViewport();
    await test.step('1. Нажать пиктограмму улыбающегося лица в той же полосе.', async () => {
      // Техдолг: .ui-kit-icon__emoji-smileys-emotion-icon; проверен: уникален и работает; категория лиц в полосе.
      await f.picker.root.locator('.ui-kit-icon__emoji-smileys-emotion-icon').click();
      // Ожидание 1: После шага 1 снова видны смайлики категории лиц и эмоций. Поле сообщения пустое.
      await expect(f.picker.root.getByText('Smileys & Emotion', { exact: true })).toBeInViewport();
      await expect(f.picker.root.getByRole('button',{ name:'😀',exact:true })).toBeInViewport();
      await expect(f.chat.input).toHaveText('');
    });
    await test.step('Постусловие. Закрыть панель нажатием на свободное место в переписке.', () =>
      closePanel(f.chat, f.picker.root));
  });
});
