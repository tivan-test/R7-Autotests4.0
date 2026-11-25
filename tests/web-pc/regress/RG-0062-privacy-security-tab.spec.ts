// Источник: Ввод ручных tests, строка a421ca3b-d7fb-4ff4-a2b8-2697b969312e
// Редакция: b55669803dacbe8d157f01951c77ea820dbe172b9f2a9cfc70d80fe079653622
import { expect, test } from '@playwright/test';
import { withSettings } from '../fixtures/contact-search/profile-settings';

test('RG-0062 Открыть вкладку «Приватность и безопасность»', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withSettings(page, testInfo, async s => {
    const privacy = s.tab('Приватность и безопасность');
    await test.step('1. Нажать «Приватность и безопасность» в окне настроек.', async () => {
      await privacy.click();
      // Ожидание 1: После шага 1 открыта вкладка «Приватность и безопасность». В блоке «Приватность» виден переключатель «В звонке».
      await expect(privacy).toHaveClass(/--active/);
      await expect(s.dialog.getByText('Приватность', { exact: true })).toBeVisible();
      const option = s.dialog.getByTestId('in-call-settings-switch-wrapper');
      await expect(option).toBeVisible();
      await expect(option).toHaveText('В звонке');
    });
  });
});
