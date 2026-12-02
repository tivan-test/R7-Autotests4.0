// Источник: Ввод ручных tests, строка a0d1513f-e858-4adb-8518-8b4df7d52991
// Редакция: 3983528deb98afc09ad2130f85cf326ce731b8e28d1047cf2e36429b9ff22299
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';

test('RG-0260 Возврат настройки скрытия участников в режиме без модерации', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.name.fill('TEST_Звонок');
    await f.next.click();
    await f.chooseType('Звонок с модерацией');
    await expect(f.form.getByText('Скрыть участников без видео и аудио', { exact: true })).toBeHidden();
    await test.step('1. Выбрать «Звонок без модерации».', async () => {
      await f.chooseType('Звонок без модерации');
      // Ожидание 1: После шага 1 параметр скрытия участников снова доступен.
      await expect(f.form.getByText('Скрыть участников без видео и аудио', { exact: true })).toBeVisible();
      await expect(f.form.getByLabel('Скрыть участников без видео и аудио', { exact: true })).toBeEnabled();
    });
  });
});
