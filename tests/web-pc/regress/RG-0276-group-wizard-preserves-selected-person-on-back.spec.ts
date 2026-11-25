// Источник: Ввод ручных tests, строка 9d969593-224c-4e43-aedb-83ce86c02cd6
// Редакция: b0d36b651bba65366979939e3232efbac1c7656c546e4ab7a34c398d5b72c54f
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { visibleSelection } from '../fixtures/member-selection/visible-selection';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0276 Сохранить выбранного П2 после возврата к участникам', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.members();
    const ui = controls(page, f.form);
    const second = 'Второй Авто Тестович';
    await f.select(second);
    await visibleSelection(ui, [second]);
    await test.step('1. Нажать «Назад» до шага «Разрешения».', async () => {
      await f.back.click();
      await expect(f.form.getByText('Разрешения', { exact: true })).toBeVisible();
    });
    await test.step('2. Нажать «Далее».', async () => {
      await f.next.click();
      // Ожидание 1: После шага 2 на шаге «Добавление участников» по-прежнему выбран П2, его имя показано один раз, счётчик равен 1.
      await expect(f.form.getByText('Добавление участников', { exact: true })).toBeVisible();
      await visibleSelection(ui, [second]);
    });
  });
});
