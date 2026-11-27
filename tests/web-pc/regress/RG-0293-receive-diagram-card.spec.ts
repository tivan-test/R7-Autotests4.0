// Источник: Ввод ручных tests, строка f712c929-ce33-4aea-9a91-3598e16eda28
// Редакция: ba946d02a8265f2e99ec804acbe7b275eb3d592e8586948ac53d74fdaa6ea153
import { expect, test } from '@playwright/test';
import { expectDiagramCard } from '../fixtures/shared-files/diagram-card';
import { withFile } from '../fixtures/shared-files/revisions/55cc9b5c2965f744/file';

test('RG-0293 Получение схемы в чате П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withFile(page, testInfo, 'diagram', browser, async f => {
    await f.prepareDraft();
    const sent = await f.send();
    const incoming = await test.step('1. Найти последнее входящее вложение от П1 с записанным названием.', async () => {
      const incoming = await f.receive();
      await expect(incoming).toHaveClass(/\bincoming__/);
      await expect(incoming.getByText(f.filename, { exact: true })).toBeVisible();
      return incoming;
    });
    await test.step('2. Сверить имя и тип карточки с исходящим сообщением П1.', async () => {
      // Ожидание 1: После шага 2 у П2 видно входящее сообщение от П1 с тем же названием и карточкой схемы.
      await expect(incoming).toHaveAttribute('data-option', 'r7-document');
      await expect(sent.getByText(f.filename, { exact: true })).toHaveText(f.filename);
      await expect(incoming.getByText(f.filename, { exact: true })).toHaveText(f.filename);
      await expectDiagramCard(sent, f.filename);
      await expectDiagramCard(incoming, f.filename);
      expect(f.filename.endsWith('.draw')).toBe(true);
      expect(f.mime).toBe('application/x-draw');
    });
  });
});
