// Источник: Ввод ручных tests, строка 79995de1-8f1a-4a6c-9839-b889c83301fe
// Редакция: 920455aac7a57a4a6d754bea61081ad58a6334ea413c556b2ecb6ee71e21782a
import { expect, test } from '@playwright/test';
import { withReactionMessage } from '../fixtures/group-numbers/rendered-message-reactions';

test('RG-0190 Заменить свою реакцию через расширенный список', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withReactionMessage(browser, page, testInfo, async (owner, other) => {
    await owner.select('👍');
    await other.count('👍', 1);
    await owner.open(true);
    await test.step('1. Выбрать 🔥.', () => owner.choice('🔥').click());
    await test.step('2. П2 посмотреть реакции сообщения.', async () => {
      // Ожидание 1: После шага 2 у сообщения осталась 🔥 со счётчиком 1. Прежняя 👍 исчезла.
      await other.count('🔥', 1);
      await expect(other.item('👍')).toHaveCount(0);
    });
  });
});
