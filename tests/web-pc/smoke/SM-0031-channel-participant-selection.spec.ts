// Источник: Ввод ручных tests, строка bab999c5-d5c0-46e4-b17d-295028128db2
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/favorites-and-menu';

test('SM-0031 Перейти к выбору участников канала', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  // Техдолг: .popup--group-settings; проверен: уникален и работает; нужен testid мастера создания.
  const wizard = page.locator('.popup--group-settings').filter({ visible: true });
  const next = wizard.getByRole('button', { name: /^Далее$/i });

  await withTestCleanup({ page, testInfo, cleanup: async () => {
    // Полная навигация закрывает только локальный незавершённый мастер П1.
    await page.goto('/chats');
    await expect(wizard).toBeHidden();
  } }, async () => {
    await test.step('Предусловие. Открыть «Разрешения» канала TEST_Канал.', async () => {
      await page.goto('/chats');
      await page.getByRole('button', { name: /^Создать$/i }).click();
      const mode = wizard.getByTestId('group-chat-switch-wrapper');
      await expect(mode).toHaveAttribute('data-state', 'false');
      await mode.click();
      await expect(mode).toHaveAttribute('data-state', 'true');
      const name = wizard.getByTestId('create-group-name-input');
      await expect(name).toHaveAttribute('placeholder', 'Название канала');
      await name.fill('TEST_Канал');
      await next.click();
      await expect(wizard.getByText('Создание канала', { exact: true })).toBeVisible();
      await next.click();
      await expect(wizard.getByText('Разрешения', { exact: true })).toBeVisible();
    });
    await test.step('1. Нажать «Далее».', async () => {
      await next.click();
      // Ожидание 1: После шага 1 открыто окно «Добавление участников» с поиском контактов.
      await expect(wizard.getByText('Добавление участников', { exact: true })).toBeVisible();
      const search = wizard.getByTestId('add-participants-search-input');
      await expect(search).toBeVisible();
      await expect(search).toBeEditable();
      await expect(wizard.getByTestId('contact-list')).toBeVisible();
    });
  });
});
