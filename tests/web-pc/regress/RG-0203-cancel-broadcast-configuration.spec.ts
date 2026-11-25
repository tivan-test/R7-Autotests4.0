// Источник: Ввод ручных tests, строка 10fec03b-639a-4f25-a43b-2f08a2ccff02
// Редакция: df4b224f40d7304885d46ae44a1bc8e6ee9affbfb097fce1093c028c6bcc0cc9
import { expect, test } from '@playwright/test';
import { withBroadcastList } from '../fixtures/saved-messages/group-broadcast';

test('RG-0203 Отменить создание конфигурации и вернуться к пустому списку трансляций', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withBroadcastList(page, testInfo, async f => {
    await f.add.click();
    await f.form.getByTestId('streams_name_input-input').fill('TEST_Черновик');
    await expect(f.form.getByTestId('streams_url_address_input-input')).toHaveValue('');
    await expect(f.form.getByTestId('streams_key_input-input')).toHaveValue('');
    await test.step('1. Нажать «Отменить».', async () => { await f.form.getByTestId('cancel-add-config-btn').click(); await expect(f.form).toBeHidden(); });
    await test.step('2. Посмотреть список трансляций.', async () => {
      // Ожидание 1: После шага 2 показан прежний пустой список конфигураций.
      await expect(f.list.getByText('Пока нет ни одной конфигурации трансляции', { exact: true })).toBeVisible();
      await expect(f.list.getByText('TEST_Черновик', { exact: true })).toBeHidden();
      await expect(f.add).toBeVisible();
    });
  });
});
