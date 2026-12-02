// Источник: Ввод ручных tests, строка a0b627da-2777-4051-b64e-6e2a0a7ac583
// Редакция: 9c5d08866f651f6d6c5ab3c4b05529d745187bc77d0f8464f989d77a66f17620
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0270 Найти П2 по имени в мастере группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.members();
    const ui = controls(page, f.form);
    await expect(ui.chips).toHaveCount(0);
    await test.step('1. Ввести в поле поиска «Второй Авто».', async () => {
      await f.search.fill('Второй Авто');
      // Ожидание 1: После шага 1 в результатах виден «Второй Авто Тестович».
      await expect(f.nameRow('Второй Авто Тестович').getByTestId('participant-title')).toHaveText('Второй Авто Тестович');
      await expect(f.nameRow('Второй Авто Тестович')).toBeVisible();
    });
  });
});
