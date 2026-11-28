// Источник: Ввод ручных tests, строка dcc1f87e-e606-4659-adfa-f1dcfd306cdf
// Редакция: afc64e28a70b2767e6ab0baf26d983c792d1064a11608c8bbfb1ca1c9bf9bfb8
import { expect, test } from '@playwright/test';
import { assertSameChat, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissOpenMenus, menuOptionIn, openFileMenu } from '../fixtures/attachment-ui';
import { expectEmptyDraft, messageIds, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

// eslint-disable-next-line playwright/no-skipped-test -- Поле выбора файла наблюдается через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Проверка системного выбора в Runner требует браузер Chromium');

test('SM-0060 Закрыть выбор совместного документа без вложения', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page, baseURL, channel }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, channel, testInfo }, async (product, picker) => {
    const chat = await openPeerChat(product);
    await withTestCleanup({ page: product, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
      await assertClosedMenus(chat);
      await expectEmptyDraft(chat);
      const original = await readHistory(chat);
      const option = await test.step('Предусловие. В пустом черновике чата П1 с П2 найти команду «Загрузить документ с устройства».', async () => {
        const menu = await openFileMenu(chat);
        const command = menuOptionIn(menu, 'Загрузить документ с устройства');
        await expect(command).toBeVisible();
        return command;
      });
      await picker.verifyAndCancel(option, title => {
        expect(title).toMatch(/^Open Files?$/);
      }, cancel => test.step('1. В системном окне нажать «Отмена», оставив выбор файла пустым.', async () => {
        await cancel();
        // Ожидание 1: После шага 1 снова виден чат с П2. Поле ввода пустое, превью вложения и нового сообщения в переписке нет.
        await expect(chat.history).toBeVisible();
        await assertSameChat(chat);
        await expectEmptyDraft(chat);
        await expect.poll(() => messageIds(chat)).toEqual(original);
      }));
    });
  });
});
