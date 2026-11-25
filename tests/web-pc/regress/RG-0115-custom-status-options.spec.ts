// Источник: Ввод ручных tests, строка a5e9eebd-b2cc-4b0d-8747-1c571194fa62
// Редакция: 6f4058c20455437ff4346b8b0fa9420f547eaf4ee3697583079a3f1e3bb92a80
import { expect, test } from '@playwright/test';
import { withMood } from '../fixtures/profile-settings/profile';

test('RG-0115 Раскрыть список настраиваемых статусов профиля', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMood(page, testInfo, true, async f => {
    await test.step('1. Раскрыть список «Статус».', async () => {
      await f.status.click();
      // Ожидание 1: После шага 1 видны варианты «Без статуса», «В отпуске», «В командировке», «На больничном», «Выходной / отгул», «Занят», «Свой статус».
      const options = ['Без статуса', 'В отпуске', 'В командировке', 'На больничном', 'Выходной / отгул', 'Занят', 'Свой статус'];
      for (const name of options) {
        const option = page.getByTestId('user-mood-item').filter({ hasText: name, visible: true });
        await expect(option).toHaveText(name);
      }
    });
  });
});
