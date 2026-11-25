// Источник: Ввод ручных tests, строка 0ebddc22-7179-4f5f-a4ad-160a014d6ada
// Редакция: 377dff79cc812b970a1547ece2a6dfec64c0a0401a590ed499dbcf900a6b0afc
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { setOption } from '../fixtures/conferences/group';

test('RG-0278 Включить ссылку и вернуть настройки срока', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page, testInfo, async f => {
    await f.next.click();
    await setOption(f.form, 'Внешняя ссылка', false);
    await expect(f.duration).toBeHidden();
    await test.step('1. Включить «Внешняя ссылка».', async () => {
      await setOption(f.form, 'Внешняя ссылка', true);
      // Ожидание 1: После шага 1 снова доступны «Настройка параметров ссылки» и список «Срок действия ссылки».
      await expect(f.form.getByText('Настройка параметров ссылки', { exact: true })).toBeVisible();
      await expect(f.form.getByText('Срок действия ссылки:', { exact: true }).filter({visible:true})).toBeVisible();
      await expect(f.duration).toBeVisible();
      await expect(f.duration).toBeEnabled();
    });
  });
});
