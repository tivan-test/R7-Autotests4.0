// Источник: Ввод ручных tests, строка 1b63abe5-f5f5-4c98-9ad5-beb8a73eae91
import { expect, test } from '@playwright/test';
import { applicationItem } from '../fixtures/favorites-and-menu';

test('SM-0036 Открыть приложение «Диск» из меню приложений', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }) => {
  const item = await test.step('Предусловие. Открыть меню приложений П1.', () =>
    applicationItem(page, 'Диск'));

  await test.step('1. В открывшемся меню нажать «Диск».', async () => {
    const [destination] = await Promise.all([page.waitForEvent('popup'), item.click()]);
    // Ожидание 1: После шага 1 в браузере открыта страница приложения «Диск».
    await expect(destination).toHaveURL(url => url.origin === 'https://cddiskdeb123446.volav.ru');
    const usage = destination.getByText(/^Использовано(?:\s|:|$)/i).filter({ visible: true });
    await expect(usage).toBeVisible();
    await expect(destination).not.toHaveTitle(/ошибка|error|bad gateway|service unavailable/i);
    const pageError = destination.getByRole('heading', {
      name: /^(?:ошибка(?: загрузки)?|страница недоступна|не уда[её]тся получить доступ|[45]\d{2}\b|bad gateway|service unavailable)/i,
    }).filter({ visible: true });
    await expect(pageError).toHaveCount(0);
  });
});
