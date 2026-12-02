// Источник: Ввод ручных tests, строка c4d109bc-afb1-4468-9f21-71d0e5d8a59e
// Редакция: b8da76a322b0bbee85448d823cad92f8e2677b865e3d0d8413db87bb7f20e78b
import { expect, test } from '@playwright/test';
import { closePanel, withEmojiDraft, visibleRow } from '../fixtures/chat-map/emoji-draft';

test('RG-0235 Вернуться к первоначальному ряду смайликов прокруткой', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withEmojiDraft(page, testInfo, '', async f => {
    const start = await visibleRow(f.picker.tabs);
    expect(start.scrollable && start.scrollTop === 0 && start.row.length > 0).toBe(true);
    await page.mouse.move(start.x,start.y);
    await page.mouse.wheel(0, 260);
    await expect.poll(async () => { const v = await visibleRow(f.picker.tabs); return v.scrollTop>0 && v.row.length>0 && v.row !== start.row; }).toBe(true);
    await test.step('1. Прокрутить сетку обратно к началу.', async () => {
      await page.mouse.wheel(0, -1400);
      // Ожидание 1: После шага 1 снова виден первоначальный ряд.
      await expect.poll(async () => { const v = await visibleRow(f.picker.tabs); return v.scrollTop === 0 && v.row === start.row; }).toBe(true);
    });
    await test.step('Постусловие. Закрыть панель нажатием на свободное место в переписке.', () =>
      closePanel(f.chat, f.picker.root));
  });
});
