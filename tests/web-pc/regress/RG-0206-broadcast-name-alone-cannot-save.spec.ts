// Источник: Ввод ручных tests, строка 9b62e517-9843-41d6-8280-44dde00a1edc
// Редакция: 5035400cc7315b2fdd7bf3aa2627ccf7f9c8accfa0e0fe711ded445f98ba3986
import { expect, test } from '@playwright/test';
import { withBroadcastList } from '../fixtures/saved-messages/owned-broadcast';

test('RG-0206 Увидеть недоступную кнопку сохранения трансляции без URL и ключа', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withBroadcastList(page, testInfo, async f => {
    await f.add.click();
    await expect(f.form).toBeVisible();
    await test.step('1. Заполнить только «Название конфигурации» текстом TEST_Черновик. Поля URL-адреса сервера и ключа оставить пустыми.', async () => {
      await f.form.getByTestId('streams_name_input-input').fill('TEST_Черновик');
      await expect(f.form.getByTestId('streams_url_address_input-input')).toHaveValue('');
      await expect(f.form.getByTestId('streams_key_input-input')).toHaveValue('');
      // Ожидание 1: После шага 1 кнопка «Сохранить» недоступна.
      await expect(f.form.getByTestId('confirm-add-config-btn')).toBeDisabled();
    });
  });
});
