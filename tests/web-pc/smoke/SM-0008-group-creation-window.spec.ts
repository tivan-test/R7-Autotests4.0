// Источник: Ввод ручных tests, строка 48b123e4-f49e-498c-9090-c4f9007c22e6
import { test, expect } from '@playwright/test';

test('SM-0008 Окно создания группы', { tag: ['@smoke', '@accounts-1'] }, async ({ page }) => {
  await page.goto('/chats');

  const title = page.getByText('Создание группы', { exact: true });
  const name = page.getByTestId('create-group-name-input');

  await test.step('1. Нажать «СОЗДАТЬ» в верхней панели.', async () => {
    const create = page.getByRole('button', { name: /^создать$/i });
    await expect(create).toBeVisible();
    await expect(create).toBeEnabled();
    await create.click();

    // Ожидание 1: После шага 1 открыто окно «Создание группы» с полем «Название группы».
    await expect(title).toBeVisible();
    await expect(name).toBeVisible();
    await expect(name).toHaveAttribute('placeholder', 'Название группы');
  });

  await test.step('2. Нажать «ОТМЕНИТЬ» в открывшемся окне.', async () => {
    const cancel = page.getByRole('button', { name: /^отменить$/i });
    await expect(cancel).toBeVisible();
    await expect(cancel).toBeEnabled();
    await cancel.click();

    // Ожидание 2: После шага 2 окно «Создание группы» закрыто.
    await expect(title).toBeHidden();
    await expect(name).toBeHidden();
  });
});
