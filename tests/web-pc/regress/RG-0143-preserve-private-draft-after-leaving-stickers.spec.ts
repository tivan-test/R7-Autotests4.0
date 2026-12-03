// Источник: Ввод ручных tests, строка 04110876-882f-4e1c-bc7f-03d8cf46873a
// Редакция: 8fbf446b8de4d51114d4ce04a2e5c8d90914d19361c0441a8af94ef47831968c
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';
import { assertClosedMenus } from '../fixtures/attachment-ui';
import { stickerPicker } from '../fixtures/message-composer/sticker-picker';
import { readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { blankHistory } from '../fixtures/personal-messages/private-text';

test('RG-0143 Сохранить текст черновика после выхода из стикеров', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  const { chat, before } = await openPeerChatAtLatest(page, new URL(baseURL).origin);
  await assertClosedMenus(chat);
  const draft = 'TEST_Черновик';
  const picker = stickerPicker(chat);
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await picker.root.isVisible()) await blankHistory(chat.history);
    const text = await chat.input.innerText();
    if (text !== '') { expect(text).toBe(draft); await chat.input.fill(''); }
  } }, async () => {
    await chat.input.fill(draft);
    await picker.openSmiles();
    await picker.stickers.click();
    await expect(picker.stickers).toHaveAttribute('data-state', 'active');
    await test.step('1. Переключиться на «Смайлики».', async () => {
      await picker.smiles.click();
      await expect(picker.smiles).toHaveAttribute('data-state', 'active');
    });
    await test.step('2. Нажать свободное место в чате.', async () => {
      await blankHistory(chat.history);
      // Ожидание 1: После шага 2 панель закрылась. В поле остался исходный текст TEST_Черновик, в историю не добавился стикер.
      await expect(picker.root).toBeHidden();
      await expect(chat.input).toHaveText(draft);
      const after = await readHistory(chat);
      // Loading older history may prepend rows; the known latest sequence must remain unchanged.
      expect(before.length ? after.slice(-before.length) : after).toEqual(before);
    });
  });
});
