// Источник: Ввод ручных tests, строка a89b47ac-d1f7-446a-9f52-76b7bd80b531
// Редакция: c198a604b320ae3fc397874cd50ca8720e6b7a70269d394eb354f1ccf3925a08
import { expect, test } from '@playwright/test';
import { openParticipantsStep } from '../fixtures/member-selection/open-participants-step';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { visibleSelection } from '../fixtures/member-selection/visible-selection';
import { controls } from '../fixtures/member-selection/participant-controls';

test('RG-0274 Добавить второго по другому запросу, сохранив первого', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await openParticipantsStep(f);
    const ui = controls(page, f.form);
    const second = 'Второй Авто Тестович', third = 'Третий Авто Тестович';

    await f.select(second);
    await expect(f.search).toHaveValue(second);
    await test.step('1. Очистить поле поиска крестиком внутри поля.', async () => {
      await f.form.getByTestId('add-participants-search-clear-button').click();
      await expect(f.search).toHaveValue('');
    });
    await test.step('2. Ввести полное имя П3.', () => f.search.fill(third));
    await test.step('3. Нажать строку П3.', async () => {
      await f.nameRow(third).click();
      // Ожидание 1: После шага 3 над поиском остались оба выбранных имени, П2 и П3, каждое по одному разу. Счётчик равен 2.
      await expect(ui.count).toHaveText('2');
      await visibleSelection(ui, [second,third]);
    });
  });
});
