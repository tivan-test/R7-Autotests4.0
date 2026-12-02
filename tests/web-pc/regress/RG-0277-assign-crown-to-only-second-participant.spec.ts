// Источник: Ввод ручных tests, строка b97b0cd6-8a1a-47c8-ba46-20421eaea6ae
// Редакция: b06b3ac7485f0113a1e03bc3ef05ac06545ce405afe2b1a20d4238324db1298e
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { controls } from '../fixtures/member-selection/participant-controls';
import { crown } from '../fixtures/member-selection/participant-controls';

test('RG-0277 Назначить роль П2 в мастере', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.name.fill('TEST_Роли_' + crypto.randomUUID());
    await f.members();
    const ui = controls(page, f.form);
    const second = 'Второй Авто Тестович', third = 'Третий Авто Тестович';

    await f.select(second);
    await f.select(third);
    await ui.selection([second,third]);
    await expect(crown(f.nameRow(third))).toBeVisible();    await expect(crown(f.nameRow(third))).toHaveAttribute('data-state','default');
    await f.search.fill(second);
    await expect(crown(f.nameRow(second))).toBeVisible();    await expect(crown(f.nameRow(second))).toHaveAttribute('data-state','default');
    await test.step('1. Нажать значок короны в строке «Второй Авто Тестович».', async () => {
      await crown(f.nameRow(second)).click();
      // Ожидание 1: После шага 1 корона П2 выделена, отметка П3 осталась исходной.
      await expect(crown(f.nameRow(second))).toBeVisible();      await expect(crown(f.nameRow(second))).toHaveAttribute('data-state','selected');
      await f.search.fill(third);
      await expect(crown(f.nameRow(third))).toBeVisible();      await expect(crown(f.nameRow(third))).toHaveAttribute('data-state','default');
    });
  });
});
