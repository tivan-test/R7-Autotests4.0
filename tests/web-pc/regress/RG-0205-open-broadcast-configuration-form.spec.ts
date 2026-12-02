// Источник: Ввод ручных tests, строка 71439005-8176-4237-a9fa-c39533286e96
// Редакция: a6e7cc165bc6788276a3e3c7f595d30980b72a3ea859493fd8d37d5006110c42
import { expect, test } from '@playwright/test';
import { withBroadcastList } from '../fixtures/saved-messages/owned-broadcast';

test('RG-0205 Открыть форму конфигурации трансляции', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withBroadcastList(page, testInfo, async f => {
    await test.step('1. Нажать «Добавить конфигурацию».', async () => {
      await f.add.click();
      // Ожидание 1: После шага 1 открыта форма с полями «Название конфигурации», «URL-адрес сервера» и «Имя/ключ потока».
      for (const [id, label] of [['streams_name_input', 'Название конфигурации'], ['streams_url_address_input', 'URL-адрес сервера'], ['streams_key_input', 'Имя/ключ потока']]) {
        await expect(f.form.getByTestId(id + '-input')).toBeVisible();
        await expect(f.form.getByTestId(id + '-input')).toHaveAttribute('placeholder',label);
      }
    });
  });
});
