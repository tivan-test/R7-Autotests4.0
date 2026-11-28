// Источник: Ввод ручных tests, строка 9cba7ea8-7e03-41b3-82dc-3accd24a76c6
// Редакция: 54f55985865043c189656e01110cbfa558f8fe8b4c92407373947f6127d580b9
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { attachmentTray } from '../fixtures/chat-dialogs/empty-draft';
import { isGeneratedName } from '../fixtures/generated-name';
import { collaborativeForm } from '../fixtures/collaborative-documents/collaborative-file';

test('RG-0243 Название таблицы по кнопке «Заполнить по умолчанию»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  const { dialog, field } = await collaborativeForm(chat, 'sheet');
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: /^отменить$/i }).click();
    await expect(attachmentTray(chat)).toBeEmpty();
  } }, async () => {
    await test.step('1. В пустом поле нажать «Заполнить по умолчанию».', async () => {
      await dialog.getByText('Заполнить по умолчанию', { exact: true }).click();
      // Ожидание 1: После шага 1 в поле появилось название с префиксом «Таблица_» и датой и временем в формате ДД.ММ.ГГГГ_чч:мм:сс.
      await expect.poll(async () => isGeneratedName(await field.inputValue(), 'Таблица', 'seconds'), {
        message: 'Название «Таблица_ДД.ММ.ГГГГ_чч:мм:сс» с корректной датой и временем',
      }).toBe(true);
    });
  });
});
