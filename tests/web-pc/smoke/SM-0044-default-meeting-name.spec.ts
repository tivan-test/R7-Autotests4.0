// Источник: Ввод ручных tests, строка f816dd65-0c03-427d-805e-6ee899eca6f7
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../../../automation/runner/test-cleanup';

test('SM-0044 Заполнить название встречи по умолчанию', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const name = page.getByTestId('create-group-name-input');
  const title = page.getByText('Создание группы', { exact: true });
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await name.isVisible() && await title.isVisible()) {
      await page.getByRole('button', { name: /^отменить$/i }).click();
      await expect(name).toBeHidden();
    }
  } }, async () => {
    await test.step('Предусловие. Открыть форму «Создание группы» у П1 и проверить пустое название.', async () => {
      await page.goto('/chats');
      await page.getByRole('button', { name: /^создать$/i }).click();
      await expect(title).toBeVisible();
      await expect(name).toBeEditable();
      await expect(name).toHaveValue('');
    });
    await test.step('1. Нажать «Заполнить по умолчанию» под полем названия.', async () => {
      await page.getByText('Заполнить по умолчанию', { exact: true }).click();
      // Ожидание 1: После шага 1 в поле появилось название в формате «Встреча_ДД.ММ.ГГГГ_чч:мм» с датой и временем.
      const format = /^Встреча_(0[1-9]|[12]\d|3[01])\.(0[1-9]|1[0-2])\.(\d{4})_([01]\d|2[0-3]):[0-5]\d$/;
      await expect(name).toHaveValue(format);
      const [, day, month, year] = format.exec(await name.inputValue())!;
      const calendarDate = new Date(0);
      calendarDate.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
      expect(calendarDate.getUTCDate(), 'Существует календарная дата названия').toBe(Number(day));
    });
  });
});
