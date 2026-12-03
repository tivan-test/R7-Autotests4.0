// Источник: Ввод ручных tests, строка 59a2d5f4-389b-496a-963b-37d49508fece
// Редакция: ac6f3d6a2069477559d109f0d076ae2bfe039d3b02c3da22527fd68126f5c0b7
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus } from '../fixtures/attachment-ui';
import { attachmentTray } from '../fixtures/chat-dialogs/empty-draft';
import { isGeneratedName } from '../fixtures/generated-name';
import { collaborativeForm } from '../fixtures/collaborative-documents/collaborative-file';

test('RG-0127 Название презентации по кнопке «Заполнить по умолчанию»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  const { dialog, field } = await collaborativeForm(chat, 'slides');
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: /^отменить$/i }).click();
    await expect(attachmentTray(chat)).toBeEmpty();
  } }, async () => {
    await test.step('1. В пустом поле нажать «Заполнить по умолчанию».', async () => {
      await dialog.getByText('Заполнить по умолчанию', { exact: true }).click();
      // Ожидание 1: После шага 1 в поле появилось название с префиксом «Презентация_» и датой и временем в формате ДД.ММ.ГГГГ_чч:мм:сс.
      await expect.poll(async () => isGeneratedName(await field.inputValue(), 'Презентация', 'seconds'), {
        message: 'Название «Презентация_ДД.ММ.ГГГГ_чч:мм:сс» с корректной датой и временем',
      }).toBe(true);
    });
  });
});
