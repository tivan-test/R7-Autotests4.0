// Источник: Ввод ручных tests, строка 121f358a-9bbb-4ef6-98d1-9c3e305f75d8
// Редакция: 409a7fb849428862bb7a9f9a15b39c69dc8fc662a8c0a900dab9baef23a4c608
import { expect, test } from '@playwright/test';
import { withMembers } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { participantName } from '../fixtures/calls-and-stickers/call';

test('RG-0148 Выбрать первого участника в поиске', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withMembers(page,testInfo,browser,3,async (f,ui) => {
    const name=participantName(2);
    await test.step('1. Ввести полное имя тестового П2.', async () => { await f.search.fill(name); await expect(f.nameRow(name)).toBeVisible(); });
    await test.step('2. Нажать его строку в результатах.', async () => {
      await f.nameRow(name).click();
      // Ожидание 1: После шага 2 над поиском появилось имя П2, счётчик выбранных равен 1.
      await expect(ui.chip(name)).toBeVisible(); await expect(ui.count).toBeVisible(); await ui.selection([name]);
    });
  });
});
