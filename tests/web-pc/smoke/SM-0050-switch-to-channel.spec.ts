// Источник: Ввод ручных tests, строка 90f60ca1-6859-43e4-998b-46fade29f281
// Редакция: a3b5fe27d4f6ffb95dde1500ae355c4d394b522c4421f8603f6a8660e3b92fe3
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/favorites-and-menu';
import { channelWizard } from '../fixtures/chat-dialogs/channel-wizard';

test('SM-0050 Переключить мастер на создание канала', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const wizard = channelWizard(page);
  await withTestCleanup({ page, testInfo, cleanup: wizard.closeDraft }, async () => {
    await test.step('Предусловие. Открыть форму «Создание группы».', wizard.openGroup);
    await test.step('1. Включить «Информационный канал».', wizard.switchToChannel);
    await test.step('2. Ввести название TEST_Канал.', async () => {
      await wizard.name.fill('TEST_Канал');
      await expect(wizard.name).toHaveValue('TEST_Канал');
    });
    await test.step('3. Нажать «Далее».', async () => {
      await wizard.next.click();
      // Ожидание 1: После шага 3 в заголовке указано «Создание канала».
      await expect(wizard.title).toBeVisible();
      await expect(wizard.title).toHaveText('Создание канала');
      await expect(wizard.form.getByText('Внешняя ссылка', { exact: true })).toBeVisible();
      await expect(wizard.name).toBeHidden();
    });
    await test.step('Постусловие. Закрыть этот черновик без создания канала.', wizard.closeDraft);
  });
});
