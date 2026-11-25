// Источник: Ввод ручных tests, строка c5289894-ee06-4582-b6dc-53c300e78c47
// Редакция: 3aa317a93dc2432a3feebb56f5912a0174d0932e3aed8438018d17bff601b6dd
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { infoPanel } from '../fixtures/conferences/group';

test('RG-0111 Открыть информацию о группе в сессии владельца П1', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (_peer, name) => {
    await expect(page.getByTestId('chat-info-panel')).toBeHidden();
    await test.step('1. П1 открыть панель информации о группе.', async () => {
      const panel = await infoPanel(page, name);
      // Ожидание 1: После шага 1 доступны просмотр участников, настройки и удаление группы.
      for (const id of ['action-button-open-room-members', 'action-button-open-room-settings', 'action-button-delete-room']) {
        const action = panel.getByTestId(id);
        await expect(action).toBeVisible();
        await expect(action).toBeEnabled();
      }
    });
  });
});
