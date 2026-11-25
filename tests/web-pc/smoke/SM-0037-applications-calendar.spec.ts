// Источник: Ввод ручных tests, строка dcf17e8c-59f4-4d97-8d3f-a63b3a237170
import { expect, test } from '@playwright/test';
import { applicationItem } from '../fixtures/favorites-and-menu';

test('SM-0037 Открыть приложение «Календарь» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Календарь'));

  await test.step('1. В открывшемся меню нажать «Календарь».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    // Ожидание 1: После шага 1 в браузере открыта страница приложения «Календарь».
    await expect(destination).toHaveURL(url => url.origin === 'https://calendardeb123446.volav.ru');
    await expect(destination.getByText('Сегодня', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(destination.getByText('Создать событие', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(destination).not.toHaveTitle(/ошибка|error|bad gateway|service unavailable/i);
    const pageError = destination.getByRole('heading', {
      name: /^(?:ошибка(?: загрузки)?|страница недоступна|не уда[её]тся получить доступ|[45]\d{2}\b|bad gateway|service unavailable)/i,
    }).filter({ visible: true });
    await expect(pageError).toHaveCount(0);
  });
});
