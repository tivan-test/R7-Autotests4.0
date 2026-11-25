// Источник: Ввод ручных tests, строка d12bf5d4-9426-40a0-b155-0487c2c23d26
// Редакция: 65d8c0104d9bf1ae51624772af5a08ccdf7c9d9578e2a404b700dc8bf52f74b4
import { expect, test } from '@playwright/test';
import { withSettingsGroup, editor, infoPanel } from '../fixtures/group-files/settings';

test('SM-0094 Владелец открывает настройки группы', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withSettingsGroup(browser, page, testInfo, async (_second, name) => {
    const panel = await infoPanel(page, name);
    const edit = editor(page);
    await test.step('1. Нажать «Настройки группы».', async () => {
      await panel.getByTestId('action-button-open-room-settings').click();
      // Ожидание 1: После шага 1 открыто «Редактирование группы»: доступны название, «Тип звонка», «Доступ по ссылке», «Разрешения», «Участники группы», кнопки «Сохранить» и «Отменить».
      await expect(edit.title).toBeVisible();
      await expect(edit.name).toHaveValue(name);
      for (const label of ['Тип звонка', 'Доступ по ссылке', 'Разрешения', 'Участники группы']) await expect(edit.tab(label)).toBeVisible();
      await expect(edit.save).toBeVisible();
      await expect(edit.cancel).toBeEnabled();
    });
  });
});
