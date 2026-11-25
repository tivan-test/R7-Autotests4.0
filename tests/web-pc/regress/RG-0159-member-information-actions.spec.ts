// Источник: Ввод ручных tests, строка c697f98d-bfa2-45d5-835e-39f084b46f87
// Редакция: add1ee6072a7c8257588d83eb8418a7af34203abd7e1ced47a99f2d95c559758
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { infoPanel } from '../fixtures/conferences/group';

test('RG-0159 Открыть информацию о группе в сессии рядового участника П2', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const prior = peer.getByTestId('chat-info-panel').filter({visible:true});
    if (await prior.isVisible()) await prior.getByTestId('action-button-close-info-panel').click();
    await expect(prior).toBeHidden();
    await test.step('1. П2 открыть панель информации о той же группе.', async () => {
      const info = await infoPanel(peer, name);
      // Ожидание 1: После шага 1 доступен просмотр участников и выход из группы. Настройки и удаление группы для П2 отсутствуют.
      await expect(info.getByTestId('action-button-open-room-members')).toBeVisible();
      await expect(info.getByTestId('action-button-leave-room')).toBeVisible();
      await expect(info.getByTestId('action-button-open-room-members')).toBeEnabled();
      await expect(info.getByTestId('action-button-leave-room')).toBeEnabled();
      await expect(info.getByTestId('action-button-open-room-settings')).toBeHidden();
      await expect(info.getByTestId('action-button-delete-room')).toBeHidden();
    });
  });
});
