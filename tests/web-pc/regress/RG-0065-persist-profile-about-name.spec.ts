// Источник: Ввод ручных tests, строка 535fd8d0-58a5-4596-9f30-4413e6869ec6
// Редакция: bc079073511c468a25ca2bce4f44a3dc5123a99a84abf3e283f923c41099947e
import { expect, test } from '@playwright/test';
import { withTestCleanup } from '../fixtures/chat';
import { profileData, withSettings } from '../fixtures/contact-search/profile-settings';

test('RG-0065 Сохранить значение «О себе» и увидеть его при повторном открытии профиля', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withSettings(page, testInfo, async s => {
    const profile = profileData(s);
    const name = (await profile.name.innerText()).trim();
    expect(name.length).toBeGreaterThan(0);
    await profile.edit.click();
    await expect(profile.field, 'Нужен П1 с пустым полем «О себе».').toHaveValue('');
    let attempted = false;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      if (!attempted) return;
      if (!(await s.dialog.isVisible())) await s.open();
      if (!(await profile.field.isVisible())) await profile.edit.click();
      const current = await profile.field.inputValue();
      if (current === '') return;
      expect(current, 'Перед очисткой должно оставаться значение, записанное текущим тестом.').toBe(name);
      await profile.field.fill('');
      await s.save.click();
      await expect(s.dialog).toBeHidden();
      await s.open();
      await profile.edit.click();
      await expect(profile.field).toHaveValue('');
    } }, async () => {
      await test.step('1. Ввести в «О себе» точное значение имени из первой строки профиля.', () => profile.field.fill(name));
      await test.step('2. Нажать «Сохранить».', async () => {
        attempted = true;
        await s.save.click();
        await expect(s.dialog).toBeHidden();
      });
      await test.step('3. Снова открыть «Настройки» через меню аватара.', async () => {
        await s.open();
        // Ожидание 1: После шага 3 значение «О себе» полностью совпадает с именем в данных профиля.
        await expect(profile.name).toHaveText(name);
        await expect(profile.about).toBeVisible();
        await expect(profile.about).toHaveText(name);
      });
    });
  });
});
