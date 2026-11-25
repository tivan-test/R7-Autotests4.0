// Источник: Ввод ручных tests, строка 952a7521-c615-40cf-9fc7-7104a11dc6e3
// Редакция: 724451cb66dea689e50b74de56a1881697559e0065551202524896501fab8760
import { expect, test } from '@playwright/test';
import { withSettingsGroup, notifications, groupTile } from '../fixtures/group-files/settings';

test('RG-0096 Отключение уведомлений через меню группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const controls = await notifications(page, name);
    await controls.set(true);
    await controls.panel.getByTestId('action-button-close-info-panel').click();
    await expect(controls.panel).toBeHidden();
    const tile = groupTile(page, name);
    const mark = tile.getByTestId('chat-details').getByTestId('mute-icon');
    await expect(mark).toHaveAttribute('data-state', 'hidden');
    await tile.click({ button: 'right' });
    const menu = page.getByTestId('context-menu').filter({ visible: true });
    const action = menu.getByTestId('context-menu-item').filter({ hasText: 'Отключить уведомления' });
    await expect(action).toBeVisible();
    await test.step('1. Выбрать «Отключить уведомления».', async () => {
      await action.click();
      await expect(menu).toBeHidden();
    });
    await test.step('2. Посмотреть строку группы.', async () => {
      // Ожидание 1: После шага 2 на строке группы появилась отметка отключённых уведомлений.
      await expect(mark).toHaveAttribute('data-state', 'visible');
      await expect(mark).toBeVisible();
    });
    await test.step('3. Открыть эту группу и её панель «Информация о группе».', async () => {
      const current = await notifications(page, name);
      // Ожидание 2: После шага 3 переключатель «Получать уведомления» выключен.
      await expect(current.switchControl).toHaveAttribute('data-state', 'false');
    });
  });
});
