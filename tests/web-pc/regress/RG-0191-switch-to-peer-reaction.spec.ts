// Источник: Ввод ручных tests, строка 17932c6e-8ff7-4764-9472-9d5b2cf27575
// Редакция: 9ed073d88f46e5bbc777115a136a3e9482797090716b5c1b82e799bbeb570702
import { expect, test } from '@playwright/test';
import { withReactionMessage } from '../fixtures/group-numbers/rendered-message-reactions';

test('RG-0191 Сменить свою реакцию на реакцию собеседника', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withReactionMessage(browser, page, testInfo, async (owner, other) => {
    await owner.select('🔥');
    await other.select('👍');
    await owner.count('🔥', 1);
    await owner.count('👍', 1);
    await test.step('1. П2 нажать на 🔥 под сообщением.', async () => {
      await other.item('🔥').click();
      // Ожидание 1: После шага 1 у П1 и П2 осталась 🔥 со счётчиком 2, отдельная 👍 исчезла.
      for (const view of [owner, other]) {
        await view.count('🔥', 2);
        await expect(view.item('👍')).toHaveCount(0);
      }
    });
  });
});
