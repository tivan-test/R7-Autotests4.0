// Источник: Ввод ручных tests, строка 76bd6057-dbf1-4638-a381-705fe376b0b2
// Редакция: 97fe26fd4b82bfcfbda92878a906e98b5d8fd247b3f15f4af916d9d4199e2dd1
import { expect, test } from '@playwright/test';
import { withMap, distance } from '../fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

test('RG-0222 Выбор другого адреса меткой', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withMap(page, testInfo, async m => {
    const before = await test.step('1. Записать адрес над картой и запомнить положение метки.', async () => ({ address: (await m.address.innerText()).trim(), pin: await m.pin() }));
    const address = await test.step('2. Перетащить саму метку на соседнюю улицу и отпустить.', () => m.dragTo('varvarka'));
    await test.step('3. Дождаться обновления адреса в верхней части окна.', async () => {
      // Ожидание 1: После шага 3 метка осталась в выбранном месте. Над картой указан адрес новой улицы.
      expect(address).not.toBe(before.address);
      expect(address).toMatch(/варварк|хрустальн/i);
      await expect(m.address).toHaveText(address);
      expect(distance(await m.pin(),before.pin)).toBeGreaterThan(8);
      expect(distance(await m.pin(),(await m.read()).points.varvarka)).toBeLessThan(8);
    });
  });
});
