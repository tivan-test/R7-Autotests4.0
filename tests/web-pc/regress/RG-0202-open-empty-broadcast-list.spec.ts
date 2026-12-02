// Источник: Ввод ручных tests, строка 735323d6-96d0-4818-9268-29b12b686999
// Редакция: d3052bfcdadc51ec17abd479761136636fe6409ad35d3ee613992a54c669410f
import { expect, test } from '@playwright/test';
import { withBroadcastList } from '../fixtures/saved-messages/owned-broadcast';
import { editor } from '../fixtures/group-files/settings';
import { channelWizard } from '../fixtures/chat-dialogs/channel-wizard';

test('RG-0202 Открыть пустой список конфигураций трансляции группы', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withBroadcastList(page, testInfo, async f => {
    const active = page.getByTestId('chats-list').getByTestId('chat-item').and(page.locator('[data-state="active"]')).getByTestId('chat-name');
    const name = (await active.innerText()).trim();
    expect(name).toMatch(/^TEST_/);
    await f.list.getByTestId('close-streams-list-btn').click();
    const settings = editor(page);
    if (!await channelWizard(page).form.isVisible()) await settings.open(name);
    await test.step('1. Выбрать «Трансляции».', async () => {
      await settings.tab('Трансляции').click();
      // Ожидание 1: После шага 1 показаны «Пока нет ни одной конфигурации трансляции» и «Добавить конфигурацию».
      await expect(f.list.getByText('Пока нет ни одной конфигурации трансляции', { exact: true })).toBeVisible();
      await expect(f.add).toHaveText('Добавить конфигурацию');
      await expect(f.add).toBeVisible();
    });
  });
});
