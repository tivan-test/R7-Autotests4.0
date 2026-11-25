// Источник: Ввод ручных tests, строка d3980b77-ca5c-4f96-ae93-658daf3be833
// Редакция: 3d2b868dbdfaa651757ab66885ef8a80f3e6480b3f7970a7c218fdfc6a5135ce
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { visibleSelection } from '../fixtures/member-selection/visible-selection';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0275 Снять одного из двух выбранных участников', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.members();
    const ui = controls(page, f.form);
    const second = 'Второй Авто Тестович', third = 'Третий Авто Тестович';

    await f.select(second);
    await f.select(third);
    await visibleSelection(ui, [second,third]);
    await test.step('1. Нажать крестик рядом с именем П2 над поиском.', async () => {
      await ui.chip(second).getByRole('button').click();
      // Ожидание 1: После шага 1 в выбранных остался только П3, счётчик равен 1.
      await expect(ui.chip(second)).toHaveCount(0);
      await visibleSelection(ui, [third]);
    });
  });
});
