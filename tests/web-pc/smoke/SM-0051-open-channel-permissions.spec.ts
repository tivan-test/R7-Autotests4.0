// Источник: Ввод ручных tests, строка ef74f924-6bf1-4c56-83bc-f46a69b5827e
// Редакция: 7f67d0815f0fb6cadf8b2fdf56a74259166ad5207dfdb8a3285e4f8cf1182a28
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/favorites-and-menu';
import { channelWizard } from '../fixtures/chat-dialogs/channel-wizard';

test('SM-0051 Открыть разрешения канала', {
  tag: ['@smoke', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const wizard = channelWizard(page);
  await withTestCleanup({ page, testInfo, cleanup: wizard.closeDraft }, async () => {
    await test.step('Предусловие. Открыть параметры канала TEST_Канал.', async () => {
      await wizard.openGroup();
      await wizard.switchToChannel();
      await wizard.name.fill('TEST_Канал');
      await expect(wizard.name).toHaveValue('TEST_Канал');
      await wizard.next.click();
      await expect(wizard.title).toHaveText('Создание канала');
      await expect(wizard.form.getByText('Внешняя ссылка', { exact: true })).toBeVisible();
    });
    await test.step('1. Перейти далее к разрешениям.', async () => {
      await wizard.next.click();
      // Ожидание 1: После шага 1 открыты «Разрешения» канала.
      await expect(wizard.title).toBeVisible();
      await expect(wizard.title).toHaveText('Разрешения');
      await expect(wizard.form.getByLabel('Обсуждения', { exact: true })).toBeEnabled();
    });
    await test.step('Постусловие. Закрыть этот черновик без создания канала.', wizard.closeDraft);
  });
});
