// Источник: Ввод ручных tests, строка 74f8f730-8d8f-4195-ab6a-57a4c931816f
import { test, expect } from '@playwright/test';

test('SM-0009 Меню приложений', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/chats');

  // Техдолг: .js-disk-menu; проверен: уникален и работает; класс может измениться, нужен testid значка приложений.
  const icon = page.locator('.js-disk-menu');
  // Техдолг: .context-menu__box; проверен: уникален и работает; общий класс подложки, нужен testid меню приложений.
  const menu = page.locator('.context-menu__box');

  await test.step('1. Нажать значок из девяти точек слева от аватара в верхней панели.', async () => {
    await expect(icon).toHaveCount(1);
    await expect(icon).toBeVisible();
    // Техдолг: .js-disk-menu; проверен: уникален и работает; нужен testid значка приложений.
    await icon.click();

    // Ожидание 1: После шага 1 открыто меню приложений с пунктами «Диск», «Календарь», «Почта».
    await expect(menu).toHaveCount(1);
    await expect(menu).toBeVisible();
    await expect(menu.getByText('Диск', { exact: true })).toBeVisible();
    await expect(menu.getByText('Календарь', { exact: true })).toBeVisible();
    await expect(menu.getByText('Почта', { exact: true })).toBeVisible();
  });

  await test.step('2. Нажать этот значок повторно.', async () => {
    await expect(icon).toBeVisible();
    // Техдолг: .js-disk-menu; проверен: уникален и работает; нужен testid значка приложений.
    // Открытая полноэкранная подложка перекрывает значок и получает ручной повторный клик.
    // Центр вычисляется из текущей геометрии того же значка, без фиксированных координат.
    const center = await icon.evaluate(element => {
      const rectangle = element.getBoundingClientRect();
      return { x: rectangle.x + rectangle.width / 2, y: rectangle.y + rectangle.height / 2 };
    });
    await page.mouse.click(center.x, center.y);

    // Ожидание 2: После шага 2 меню приложений закрыто.
    await expect(menu).toBeHidden();
    await expect(menu.getByText('Диск', { exact: true })).toBeHidden();
    await expect(menu.getByText('Календарь', { exact: true })).toBeHidden();
    await expect(menu.getByText('Почта', { exact: true })).toBeHidden();
  });
});
