// Источник: Ввод ручных tests, строка 3554af4e-af19-4bd0-bf16-a4ee4c3d06de
import { expect, test } from '@playwright/test';
import { attachmentLabels, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissAttachmentMenus, dismissOpenMenus, menuOptionIn, openAttachmentMenu } from '../fixtures/attachment-ui';

test('SM-0045 Открыть меню скрепки', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с тестовым П2 и проверить пустое поле.', () =>
    openPeerChat(page));
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    await test.step('1. Нажать скрепку слева от поля ввода сообщения.', async () => {
      const root = await openAttachmentMenu(chat);
      // Ожидание 1: После шага 1 над скрепкой видны «Документ для совместной работы», «Фото или видео», «Файл», «Аудиофайл» и «Точка на карте».
      const button = await chat.attachment.boundingBox();
      if (!button) throw Error('Не удалось определить положение скрепки.');
      for (const label of attachmentLabels) {
        const item = menuOptionIn(root, label);
        await expect(item).toBeVisible();
        await expect.poll(async () => {
          const box = await item.boundingBox();
          return box ? box.y + box.height / 2 < button.y + button.height / 2 : false;
        }, { message: 'Пункт «' + label + '» над скрепкой' }).toBe(true);
      }
    });
    await test.step('Постусловие. Нажать на свободное место переписки и проверить закрытие меню.', () =>
      dismissAttachmentMenus(chat));
  });
});
