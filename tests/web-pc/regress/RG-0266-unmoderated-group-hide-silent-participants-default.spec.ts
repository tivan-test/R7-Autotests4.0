// Источник: Ввод ручных tests, строка 6dbf7665-9a76-4037-80d1-53544c497467
// Редакция: dd9789f738194ca252d84193d0967ccde375b8eae9aff907da9f8e3aa928b5c4
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';

test('RG-0266 Видимость настройки скрытия участников в режиме без модерации', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.name.fill('TEST_Звонок');
    await test.step('1. Нажать «Далее».', async () => {
      await f.next.click();
      await expect(f.form.getByText('Звонок без модерации', { exact: true })).toBeVisible();
      // Техдолг: .component-ui__radio; проверен: уникален и работает; строка режима звонка в форме.
      const callType = f.form.locator('.component-ui__radio').filter({ has: page.getByText('Звонок без модерации', { exact: true }) });
      await expect(callType.getByRole('radio')).toBeChecked();
      // Ожидание 1: После шага 1 для звонка без модерации доступен выключенный параметр «Скрыть участников без видео и аудио».
      await expect(f.form.getByText('Скрыть участников без видео и аудио', { exact: true })).toBeVisible();
      await expect(f.form.getByLabel('Скрыть участников без видео и аудио', { exact: true })).toBeEnabled();
      await expect(f.form.getByLabel('Скрыть участников без видео и аудио', { exact: true })).not.toBeChecked();
    });
  });
});
