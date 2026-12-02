// Источник: Ввод ручных tests, строка 7e89d086-2316-4115-acc6-8dd23a78b830
// Редакция: 1dd0980375dbcee3c268ab5fb86526a511929c64005818a8d3ed249a9b9aeffd
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { withSettingsGroup, notifications } from '../fixtures/group-files/settings';

test('RG-0093 Выключить уведомления у П2 и проверить сохранение', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (second, name) => {
    const p1 = await notifications(page, name);
    await p1.set(true);
    const p2 = await notifications(second, name);
    await p2.set(true);
    await withTestCleanup({ page: second, testInfo, cleanup: async () => {
      await second.goto('/chats');
      const restored = await notifications(second, name);
      await restored.set(true);
      await expect(restored.switchControl).toHaveAttribute('data-state', 'true');
    } }, async () => {
      await test.step('1. На П2 выключить «Получать уведомления».', async () => {
        await p2.action.click();
        await expect(p2.switchControl).toHaveAttribute('data-state', 'false');
      });
      await test.step('2. Закрыть панель группы.', async () => {
        await p2.panel.getByTestId('action-button-close-info-panel').click();
        await expect(p2.panel).toBeHidden();
      });
      await test.step('3. Снова открыть панель группы на П2.', async () => {
        const reopened = await notifications(second, name);
        // Ожидание 1: После шага 3 переключатель у П2 выключен.
        await expect(reopened.switchControl).toHaveAttribute('data-state', 'false');
      });
    });
  });
});
