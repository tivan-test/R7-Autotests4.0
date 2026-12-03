// Источник: Ввод ручных tests, строка b5c8b16f-cbfa-4899-a3c4-c2a3a9adf317
// Редакция: 424944b2e564cc1a4d08d25f323b3643e607f832e9d9740575ac8f446acfe8f6
import { expect, test } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus } from '../fixtures/attachment-ui';
import { attachmentTray } from '../fixtures/chat-dialogs/empty-draft';
import { isGeneratedName } from '../fixtures/generated-name';
import { collaborativeForm } from '../fixtures/shared-files/revisions/55cc9b5c2965f744/file';

test('RG-0119 Название схемы по кнопке «Заполнить по умолчанию»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  await assertClosedMenus(chat);
  const { dialog, field } = await collaborativeForm(chat, 'diagram');
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: /^отменить$/i }).click();
    await expect(attachmentTray(chat)).toBeEmpty();
  } }, async () => {
    await test.step('1. В пустом поле нажать «Заполнить по умолчанию».', async () => {
      await dialog.getByText('Заполнить по умолчанию', { exact: true }).click();
      // Ожидание 1: После шага 1 в поле появилось название с префиксом «Схема_» и датой и временем в формате ДД.ММ.ГГГГ_чч:мм:сс.
      await expect.poll(async () => isGeneratedName(await field.inputValue(), 'Схема', 'seconds'), {
        message: 'Название «Схема_ДД.ММ.ГГГГ_чч:мм:сс» с корректной датой и временем',
      }).toBe(true);
    });
  });
});
