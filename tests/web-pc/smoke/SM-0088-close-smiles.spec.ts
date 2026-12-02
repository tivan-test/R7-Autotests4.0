// Источник: Ввод ручных tests, строка 17cd6d20-893d-46c0-aa06-aa072cbdb287
// Редакция: d439f5b0f72b7a409709d36b66554a6382de86ee4b25cf27efa1d8fdf1db316c
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { stickerPicker } from '../fixtures/message-composer/sticker-picker';

import { closePicker } from '../fixtures/calls-and-stickers/panel';

test('SM-0088 Закрыть панель смайликов', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await openPeerChat(page);
  const panel = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await panel.root.isVisible()) await closePicker(chat, panel.root);
  } }, async () => {
    await test.step('Предусловие. Открыть вкладку «Смайлики».', () => panel.openSmiles());
    await test.step('1. Нажать на свободное место в переписке.', async () => {
      await closePicker(chat, panel.root);
      // Ожидание 1: После шага 1 панель закрылась, открыт тот же чат.
      await expect(panel.root).toBeHidden();
      await assertSameChat(chat);
    });
  });
});
