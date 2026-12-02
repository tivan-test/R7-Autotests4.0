// Источник: Ввод ручных tests, строка 0ee2c2a9-7fc7-42b1-9155-34aa841baf14
// Редакция: 82ebcac68fe965fa2ae5ab7eafc8e9f7c180c66e00c2f54f5ff8dcf8649177fa
import { expect, test } from '@playwright/test';
import { withSettingsGroup, notifications, groupTile } from '../fixtures/group-files/settings';

test('RG-0097 Включение уведомлений через меню группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const controls = await notifications(page, name);
    await controls.set(false);
    await controls.panel.getByTestId('action-button-close-info-panel').click();
    await expect(controls.panel).toBeHidden();
    const tile = groupTile(page, name);
    const mark = tile.getByTestId('chat-details').getByTestId('mute-icon');
    await expect(mark).toHaveAttribute('data-state', 'visible');
    await tile.click({ button: 'right' });
    const menu = page.getByTestId('context-menu').filter({ visible: true });
    const action = menu.getByTestId('context-menu-item').filter({ hasText: 'Включить уведомления' });
    await expect(action).toBeVisible();
    await test.step('1. Выбрать «Включить уведомления».', async () => {
      await action.click();
      await expect(menu).toBeHidden();
    });
    await test.step('2. Посмотреть строку этой же группы.', async () => {
      // Ожидание 1: После шага 2 отметка отключённых уведомлений исчезла со строки выбранной группы.
      await expect(tile).toBeVisible();
      await expect(mark).toBeHidden();
    });
  });
});
