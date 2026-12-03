// Источник: Ввод ручных tests, строка f3013228-1e0a-4782-8c78-0bd0d1b22f54
import { expect, test } from '@playwright/test';
import { applicationItem } from '../fixtures/favorites-and-menu';

test('SM-0038 Открыть приложение «Почта» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Почта'));

  await test.step('1. В открывшемся меню нажать «Почта».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    // Ожидание 1: После шага 1 в браузере открыта страница приложения «Почта».
    await expect(destination).toHaveURL(url => url.origin === 'https://cdmaildeb123446.volav.ru');
    const compose = destination.getByRole('button').filter({ has: destination.getByText('Написать', { exact: true }).filter({ visible: true }), visible: true });
    await expect(compose).toBeVisible();
    await expect(destination).not.toHaveTitle(/ошибка|error|bad gateway|service unavailable/i);
    const pageError = destination.getByRole('heading', {
      name: /^(?:ошибка(?: загрузки)?|страница недоступна|не уда[её]тся получить доступ|[45]\d{2}\b|bad gateway|service unavailable)/i,
    }).filter({ visible: true });
    await expect(pageError).toHaveCount(0);
  });
});
