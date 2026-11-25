// Источник: Ввод ручных tests, строка 37228259-9cfc-4776-ab16-0ff35d606181
import { expect, test } from '@playwright/test';
import { collaborativeLabels, openPeerChat, withTestCleanup } from '../fixtures/chat';
import { assertClosedMenus, dismissAttachmentMenus, dismissOpenMenus, hoverFileMenu, openAttachmentMenu } from '../fixtures/attachment-ui';

test('SM-0046 Открыть подменю «Документ для совместной работы»', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const chat = await test.step('Предусловие. Открыть личный чат П1 с тестовым П2 и проверить пустое поле.', () =>
    openPeerChat(page));
  await assertClosedMenus(chat);
  await withTestCleanup({ page, testInfo, cleanup: () => dismissOpenMenus(chat) }, async () => {
    const root = await test.step('Предусловие. Открыть меню скрепки.', () => openAttachmentMenu(chat));
    await test.step('1. Навести указатель на «Документ для совместной работы».', async () => {
      const { parent, submenu } = await hoverFileMenu(chat, root);
      // Ожидание 1: После шага 1 рядом открылось подменю с пятью пунктами: «Создать документ», «Создать таблицу», «Создать презентацию», «Создать схему», «Загрузить документ с устройства».
      const choices = submenu.getByTestId('context-menu-item').filter({ visible: true });
      await expect.poll(async () => (await choices.allInnerTexts()).map(text => text.trim()).sort(), {
        message: 'В одном подменю ровно пять авторских пунктов',
      }).toEqual([...collaborativeLabels].sort());
      await expect.poll(async () => {
        const [row, menu] = await Promise.all([parent.boundingBox(), submenu.boundingBox()]);
        if (!row || !menu) return false;
        const gap = Math.min(Math.abs(menu.x - row.x - row.width), Math.abs(row.x - menu.x - menu.width));
        const overlapsRow = menu.y < row.y + row.height && row.y < menu.y + menu.height;
        return overlapsRow && gap <= row.height / 2;
      }, { message: 'Подменю примыкает к левому или правому краю родительской строки' }).toBe(true);
    });
    await test.step('Постусловие. Нажать на свободное место переписки и проверить закрытие меню.', () =>
      dismissAttachmentMenus(chat));
  });
});
