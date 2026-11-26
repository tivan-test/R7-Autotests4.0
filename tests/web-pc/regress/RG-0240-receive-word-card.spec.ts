// Источник: Ввод ручных tests, строка 81a02c8f-edb8-4dc3-a39c-3b55a0389c3f
// Редакция: 946ab14e14b5eabe1ac6cbd1ae41b3304a07035b7f154e92e9f271baa27de426
import { expect, test } from '@playwright/test';
import { withCollaborativeFile } from '../fixtures/chat-events/revisions/e79c3f102ba6a204/word-file';

test('RG-0240 Получение документа в чате П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'doc', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = f.receive();
    await test.step('1. Найти последнее входящее вложение от П1 с записанным названием.', async () => {
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
    });
    await test.step('2. Сверить имя и тип карточки с исходящим сообщением П1.', async () => {
      // Ожидание 1: После шага 2 у П2 видно входящее сообщение от П1 с тем же названием и карточкой текстового документа.
      await expect(incoming).toHaveAttribute('data-option', 'r7-document');
      await expect(sent.getByText(f.filename, { exact: true })).toHaveText(f.filename);
      await expect(incoming.getByText(f.filename, { exact: true })).toHaveText(f.filename);
      for (const card of [sent, incoming]) {
        const title = await card.evaluate((el, filename) => [...el.querySelectorAll('[class*="r7DocumentFragment__"] [class^="title__"]')].filter(n =>
          n.checkVisibility({ visibilityProperty:true, opacityProperty:true }) && n.textContent?.trim() === filename && n.getBoundingClientRect().width > 0).length, f.filename);
        expect(title).toBe(1);
      }
      expect(f.filename.endsWith('.docx')).toBe(true);
    });
  });
});
