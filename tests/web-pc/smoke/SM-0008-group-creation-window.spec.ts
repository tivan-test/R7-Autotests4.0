// Источник: Ввод ручных tests, строка 48b123e4-f49e-498c-9090-c4f9007c22e6
import { test, expect } from '@playwright/test';

test('SM-0008 Окно создания группы', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/chats');

  // Техдолг: .popup--group-settings; проверен: уникален и работает; нужен testid контейнера окна создания группы.
  const popup = page.locator('.popup--group-settings');
  const title = popup.getByText('Создание группы', { exact: true });
  const name = popup.getByTestId('create-group-name-input');

  await test.step('1. Нажать «СОЗДАТЬ» в верхней панели.', async () => {
    const create = page.getByRole('button', { name: /^создать$/i });
    await expect(create).toBeVisible();
    await expect(create).toBeEnabled();
    await expect(popup).toBeHidden();
    await create.click();

    // Ожидание 1: После шага 1 открыто окно «Создание группы» с полем «Название группы».
    await expect(popup).toBeVisible();
    await expect(title).toBeVisible();
    await expect(name).toBeVisible();
    await expect(name).toHaveAttribute('placeholder', 'Название группы');
  });

  await test.step('2. Нажать «ОТМЕНИТЬ» в открывшемся окне.', async () => {
    const cancel = popup.getByRole('button', { name: /^отменить$/i });
    await expect(cancel).toBeVisible();
    await expect(cancel).toBeEnabled();
    // Сохраняет открытый узел, даже если отмена снимет CSS-класс.
    const openedPopup = await popup.elementHandle();
    try {
      await cancel.click();

      // Ожидание 2: После шага 2 окно «Создание группы» закрыто.
      await expect(popup).toBeHidden();
      await expect.poll(() => openedPopup.isVisible(), {
        message: 'Открытое окно «Создание группы» скрыто',
      }).toBe(false);
      await expect(page.getByText('Создание группы', { exact: true })).toBeHidden();
      await expect(page.getByTestId('create-group-name-input')).toBeHidden();
    } finally {
      await openedPopup.dispose();
    }
  });
});
