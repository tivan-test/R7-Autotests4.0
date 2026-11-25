// Источник: Ввод ручных tests, строка b655da62-4e0b-4c17-a90f-759ad10742ed
// Редакция: 444eddabbb83f541403f4a5c60da71526bf7d10e0fae14f24c9eba5ab7868398
import { expect, test } from '@playwright/test';
import { withOptions } from '../fixtures/creation-permissions/options';

test('RG-0259 Сохранить выбранный срок ссылки при возврате назад', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withOptions(page,testInfo, { link:true }, async f => {
    for (const value of ['2 часа','1 день','7 дней','3 месяца','без срока']) {
      await test.step('1. Раскрыть список «Срок действия ссылки».', async () => { await f.duration.click(); await expect(f.menu).toBeVisible(); });
      await test.step('2. Выбрать значение текущего прохода.', async () => {
        await f.menu.getByText(value,{exact:true}).click();
        // Ожидание 1: После шага 2 рядом с полем показан выбранный срок.
        await expect(f.duration).toBeVisible();
        await expect(f.duration).toHaveText(value);
      });
      await test.step('3. Нажать «Далее».', () => f.permissions());
      await test.step('4. Вернуться кнопкой «Назад».', async () => {
        await f.back.click();
        // Ожидание 2: После шага 4 для внешней ссылки по-прежнему указан срок текущего прохода.
        await expect(f.toggle('external')).toBeChecked();
        await expect(f.duration).toBeVisible();
        await expect(f.duration).toHaveText(value);
      });
    }
  });
});
