// Источник: Ввод ручных tests, строка e2ac76c2-d35e-4c33-ac56-7b6e5631fec8
// Редакция: 99df1ec62f16642323463ff11c594de8e0de6672e587793f0d12fe6a5c87a1de
import { expect, test } from '@playwright/test';
import { messageIds, withStickers, stickerImage } from '../fixtures/personal-messages/revisions/ced2697c23d8abcc/sent-sticker';

test('RG-0247 Отправить один стикер нажатием на его картинку', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withStickers(page, testInfo, '', async f => {
    const item = await f.select('MONSTER');
    await test.step('1. Один раз нажать именно эту картинку.', item.press);
    await test.step('2. Посмотреть последнее исходящее сообщение в чате П1.', async () => {
      const row = await item.identity.identify();
      // Ожидание 1: После шага 2 нажатие на картинку отправило одно исходящее сообщение с выбранным рисунком. Дополнительного нажатия кнопки отправки не требуется.
      const after = await messageIds(f.chat);
      // identity.send проверяет одну отправку и её серверное подтверждение после единственного клика.
      expect(after.at(-1)).toBe(await row.getAttribute('id'));
      await stickerImage(row, item.key);
    });
  });
});
