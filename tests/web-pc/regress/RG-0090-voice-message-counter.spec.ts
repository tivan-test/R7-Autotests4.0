// Источник: Ввод ручных tests, строка 00be3f02-1984-4f3c-922d-5ad52b8bf95c
// Редакция: 0fe21d54313e3ed134f82af84bd98a63ba81444e0dcdb3e7ab2b196090635a75
import { expect, test } from '@playwright/test';
import { withSettingsGroup, infoPanel } from '../fixtures/group-files/settings';

test('RG-0090 Увидеть нулевой счётчик «Голосовые сообщения» в информации группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (second, name) => {
    const panel = await infoPanel(second, name);
    const voice = panel.getByTestId('action-button-open-voice-message');
    await test.step('1. Найти строку «Голосовые сообщения».', async () => {
      await expect(voice.getByText('Голосовые сообщения', { exact: true })).toBeVisible();
    });
    await test.step('2. Посмотреть счётчик.', async () => {
      // Ожидание 1: После шага 2 счётчик в строке «Голосовые сообщения» равен 0.
      await expect(voice.getByText('0', { exact: true })).toBeVisible();
    });
  });
});
