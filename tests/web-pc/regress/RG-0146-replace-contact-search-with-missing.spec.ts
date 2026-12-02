// Источник: Ввод ручных tests, строка 38907f48-6ce5-4717-9f00-5e225a51db95
// Редакция: 836a9bb81073c5e6da94de8e819d7ff41d59a91f68e78e2cd7222552547b5fef
import { expect, test } from '@playwright/test';
import { withMembers,missing } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { participantName } from '../fixtures/calls-and-stickers/call';

test('RG-0146 Ввести имя без совпадений в поиске участников группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withMembers(page,testInfo,browser,2,async (f) => {
    const p2=participantName(2);
    await f.search.fill('Второй Авто'); await expect(f.nameRow(p2)).toBeVisible();
    await test.step('1. Заменить запрос на заведомо отсутствующее имя TEST_НетТакогоКонтакта.', async () => {
      await f.search.fill(missing);
      // Ожидание 1: После шага 1 список совпадений пуст.
      await expect(f.search).toHaveValue(missing); await expect(f.nameRow(p2)).toBeHidden();
      await expect(f.form.getByTestId('contact-list-item')).toHaveCount(0);
    });
  });
});
