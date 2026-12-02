// Источник: Ввод ручных tests, строка c788b04d-9410-4ad6-8b35-578132b9be66
// Редакция: 9850d23069578a99a550ea33d764002cc712395727abfc14b115caa324d147a5
import { expect, test } from '@playwright/test';
import { closePanel, withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0226 Перейти к категории смайликов с животными', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, '', async f => {
    // Техдолг: .ui-kit-icon__emoji-smileys-emotion-icon; проверен: уникален и работает; исходная категория лиц.
    await f.picker.root.locator('.ui-kit-icon__emoji-smileys-emotion-icon').click();
    await expect(f.picker.root.getByText('Smileys & Emotion', { exact: true })).toBeInViewport();
    await test.step('1. В нижней полосе панели нажать пиктограмму животного.', async () => {
      // Техдолг: .ui-kit-icon__emoji-animals-nature-icon; проверен: уникален и работает; категория животных в нижней панели.
      await f.picker.root.locator('.ui-kit-icon__emoji-animals-nature-icon').click();
      // Ожидание 1: После шага 1 показаны смайлики из категории животных.
      await expect(f.picker.root.getByText('Animals & Nature', { exact: true })).toBeInViewport();
      await expect(f.picker.root.getByRole('button', { name: '🐶', exact: true })).toBeInViewport();
    });
    await test.step('Постусловие. Закрыть панель нажатием на свободное место в переписке.', () =>
      closePanel(f.chat, f.picker.root));
  });
});
