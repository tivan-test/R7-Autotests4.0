// Источник: Ввод ручных tests, строка cb51e840-6e53-4058-9639-aed79be53f11
import { test, expect } from '@playwright/test';
import { openFavorites } from '../fixtures/favorites-and-menu';

test('SM-0033 Открыть панель информации чата «Избранное»', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await test.step('Предусловие: открыт чат «Избранное», панель информации закрыта.', async () => {
    await openFavorites(page);
    const panel = page.getByTestId('chat-info-panel');
    if (await panel.isVisible()) {
      await panel.getByTestId('action-button-close-info-panel').click();
    }
    await expect(panel).toBeHidden();
  });

  await test.step('1. Нажать кнопку со стрелкой справа от лупы в заголовке чата.', async () => {
    // Техдолг: a.js-info-panel-switch; проверен: уникален и работает; риск: переименование класса переключателя; добавить: chat-info-panel-toggle.
    const informationButton = page.getByTestId('chat-main').locator('a.js-info-panel-switch');
    await expect(informationButton).toHaveCount(1);
    await expect(informationButton).toBeVisible();
    await expect(informationButton).toBeEnabled();
    await informationButton.click();
    // Ожидание 1: После шага 1 справа открыта панель «Информация» с названием «Избранное». В ней видны «Фотографии», «Файлы», «Аудиофайлы», «Видеофайлы», «Документы», «Ссылки» и «Голосовые сообщения».
    const panel = page.getByTestId('chat-info-panel');
    await expect(panel).toBeVisible();
    const header = panel.getByTestId('chat-info-panel-header');
    const name = panel.getByTestId('chat-info-panel-favorites-info');
    await expect(header).toHaveText('Информация');
    await expect(header).toBeVisible();
    await expect(name).toHaveText('Избранное');
    await expect(name).toBeVisible();
    await expect(panel.getByText('Фотографии', { exact: true })).toBeVisible();
    await expect(panel.getByText('Файлы', { exact: true })).toBeVisible();
    await expect(panel.getByText('Аудиофайлы', { exact: true })).toBeVisible();
    await expect(panel.getByText('Видеофайлы', { exact: true })).toBeVisible();
    await expect(panel.getByText('Документы', { exact: true })).toBeVisible();
    await expect(panel.getByText('Ссылки', { exact: true })).toBeVisible();
    await expect(panel.getByText('Голосовые сообщения', { exact: true })).toBeVisible();
  });
});
