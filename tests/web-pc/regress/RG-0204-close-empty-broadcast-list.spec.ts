// Источник: Ввод ручных tests, строка 9f3a433c-57e7-4e72-9a08-9cee442650c4
// Редакция: c05a203a700faf78fef6d21bda2957089e9e12798b8c4e43e060dc02809703e7
import { expect, test } from '@playwright/test';
import { withBroadcastList } from '../fixtures/saved-messages/owned-broadcast';

test('RG-0204 Закрыть пустой список конфигураций трансляции', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withBroadcastList(page, testInfo, async f => {
    await expect(f.list.getByText('Пока нет ни одной конфигурации трансляции', { exact: true })).toBeVisible();
    await test.step('1. Нажать «Закрыть».', async () => {
      await f.list.getByTestId('close-streams-list-btn').click();
      // Ожидание 1: После шага 1 окно списка трансляций закрыто.
      await expect(f.list).toBeHidden();
      await expect(page.getByTestId('close-streams-list-btn')).toBeHidden();
      await expect(page.getByTestId('add-streams-config')).toBeHidden();
    });
  });
});
