// Источник: Ввод ручных tests, строка 75bc788e-b161-442f-840b-0adf4d4bb895
// Редакция: 3ac3ef01b10fcfbcebd2bd74ad59423a68231a6aa0ff027d5ac1b1e242b2c5b3
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { attachmentTray } from '../fixtures/chat-dialogs/empty-draft';
import { isGeneratedName } from '../fixtures/generated-name';
import { collaborativeForm } from '../fixtures/chat-events/revisions/e79c3f102ba6a204/word-file';

test('RG-0237 Название документа по кнопке «Заполнить по умолчанию»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  const { dialog, field } = await collaborativeForm(chat, 'doc');
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: /^отменить$/i }).click();
    await expect(attachmentTray(chat)).toBeEmpty();
  } }, async () => {
    await test.step('1. В пустом поле нажать «Заполнить по умолчанию».', async () => {
      await dialog.getByText('Заполнить по умолчанию', { exact: true }).click();
      // Ожидание 1: После шага 1 в поле появилось название с префиксом «Документ_» и датой и временем в формате ДД.ММ.ГГГГ_чч:мм:сс.
      await expect.poll(async () => isGeneratedName(await field.inputValue(), 'Документ', 'seconds'), {
        message: 'Название «Документ_ДД.ММ.ГГГГ_чч:мм:сс» с корректной датой и временем',
      }).toBe(true);
    });
  });
});
