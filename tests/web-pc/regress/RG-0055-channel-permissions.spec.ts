// Источник: Ввод ручных tests, строка 3ff4fde0-c44e-4510-a7a0-2d75747ebf26
// Редакция: 2ac50e8b7dfa6384737a2ec5c148f4a1d11425bf354f18190aa5e9736fc28d3f
import { expect, test } from '@playwright/test';
import { withClosedWizard } from '../fixtures/call-history/group-channel-form';

test('RG-0055 Проверить доступные разрешения канала', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withClosedWizard(page, testInfo, async wizard => {
    await wizard.open();
    await wizard.enableChannel();
    await wizard.next.click();
    await test.step('1. Осмотреть второй шаг.', async () => {
      await expect(wizard.form.getByText('Создание канала', { exact: true })).toBeVisible();
      await expect(wizard.form.getByText('Внешняя ссылка', { exact: true })).toBeVisible();
    });
    await test.step('2. Перейти кнопкой «Далее» к «Разрешениям».', async () => {
      await wizard.next.click();
      await expect(wizard.form.getByText('Разрешения', { exact: true })).toBeVisible();
    });
    await test.step('3. Прокрутить разрешения до конца.', async () => {
      const discussions = wizard.form.getByText('Обсуждения', { exact: true });
      const atBottom = await discussions.evaluate(label => {
        const dialog = label.closest('.popup--group-settings');
        let fits = false;
        for (let node = label.parentElement; node && dialog?.contains(node); node = node.parentElement) {
          if (!/auto|scroll|overlay/.test(getComputedStyle(node).overflowY) || !node.clientHeight) continue;
          if (node.scrollHeight <= node.clientHeight) { fits = true; continue; }
          node.scrollTo({ top: node.scrollHeight, behavior: 'instant' });
          return Math.abs(node.scrollHeight - node.clientHeight - node.scrollTop) <= 1;
        }
        return fits;
      });
      // Ожидание 1: После шага 3 доступны «Реакции» и «Обсуждения», отдельного разрешения «Реакции в звонке» нет.
      expect(atBottom).toBe(true);
      for (const name of ['Реакции', 'Обсуждения']) {
        await expect(wizard.form.getByText(name, { exact: true })).toBeVisible();
        await expect(wizard.form.getByLabel(name, { exact: true })).toBeEnabled();
      }
      await expect(wizard.form.getByText('Реакции в звонке', { exact: true })).toBeHidden();
      await expect(wizard.form.getByLabel('Реакции в звонке', { exact: true })).toBeHidden();
    });
  });
});
