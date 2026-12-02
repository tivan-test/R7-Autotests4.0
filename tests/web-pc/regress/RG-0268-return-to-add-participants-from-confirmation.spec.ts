// Источник: Ввод ручных tests, строка cb3f4942-57b9-4e74-983e-1daf1f37def7
// Редакция: 4cb96a9f68d8aebd1393e97346a44cd1f2bdf136689003ca40456c21d45e9064
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0268 Вернуться из предупреждения к добавлению участников', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.members();
    const ui = controls(page, f.form);
    await f.create.click();
    await expect(ui.warning).toBeVisible();
    await test.step('1. Нажать «Добавить участников».', async () => {
      await ui.warning.getByRole('button', { name: /^добавить участников$/i }).click();
      // Ожидание 1: После шага 1 снова доступен поиск в окне «Добавление участников».
      await expect(ui.warning).toBeHidden();
      await expect(f.form.getByText('Добавление участников', { exact: true })).toBeVisible();
      await expect(f.search).toBeEditable();
    });
  });
});
