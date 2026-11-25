// Источник: Ввод ручных tests, строка d438c2c6-6c3e-40ff-b1c4-c4ebcdec4688
// Редакция: 0381732faa65823425b52cb4152c394e32f7da4e2cd25975f88c3354fa7ab721
import { expect, test } from '@playwright/test';
import { withReactionMessage } from '../fixtures/group-numbers/rendered-message-reactions';

test('SM-0119 Вторая реакция 👍 увеличивает общий счётчик до двух', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withReactionMessage(browser, page, testInfo, async (owner, other) => {
    await owner.select('👍');
    await owner.count('👍', 1);
    await other.count('👍', 1);
    await test.step('1. П2 нажать 👍 под этим же сообщением.', async () => {
      await other.item('👍').click();
      // Ожидание 1: После шага 1 счётчик той же реакции у П1 возрастает до 2.
      await owner.count('👍', 2);
      await expect(owner.item('👍')).toHaveCount(1);
    });
  });
});
