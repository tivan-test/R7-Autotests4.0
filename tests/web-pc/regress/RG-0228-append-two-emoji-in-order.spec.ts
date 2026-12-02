// Источник: Ввод ручных tests, строка 2b1bdcc6-435a-4a21-98f4-74db548bf602
// Редакция: 4620034bc85ac58357eb94a5a02a6a0814f90ca5ce46743de0a12460392cbd61
import { expect, test } from '@playwright/test';
import { withEmojiDraft } from '../fixtures/chat-map/emoji-draft';

test('RG-0228 Вставить два смайлика после текста в порядке выбора', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, 'TEST_', async f => {
    await test.step('1. Выбрать 😀.', () => f.choose('😀'));
    await test.step('2. Если панель свернулась, открыть её снова.', async () => { if (!(await f.picker.root.isVisible())) await f.picker.openSmiles(); });
    await test.step('3. Выбрать 😉.', () => f.choose('😉'));
    await test.step('4. Посмотреть черновик целиком.', async () => {
      // Ожидание 1: После шага 4 черновик содержит TEST_😀😉. Оба смайлика стоят после текста в порядке выбора.
      await expect(f.chat.input).toHaveText('TEST_😀😉');
    });
  });
});
