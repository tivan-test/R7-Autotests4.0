// Источник: Ввод ручных tests, строка c90eadab-43b8-4b31-bcda-3bf9618ec1a6
// Редакция: 4b4066bb405514525cfff4a7f3c7c13851a749bd2155a2153d4f097907095a25
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { pasteGroupDescription } from '../fixtures/creation-options/paste-group-description';
import { withCopiedText } from '../fixtures/native-clipboard-source';

test('RG-0264 Заполнить описание группы до 220 символов', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    const text = 'А'.repeat(220);
    await withCopiedText(page, text, () =>
      test.step('1. Вставить в пустое поле «Описание группы (опционально)» 220 букв «А».', async () => {
        const limit = await pasteGroupDescription(f, text);
        // Ожидание 1: После шага 1 счётчик показывает «220 / 220».
        await expect(limit).toBeVisible();
      }));
  });
});
