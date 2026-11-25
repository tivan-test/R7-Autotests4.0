// Источник: Ввод ручных tests, строка 864b44f7-ff38-4ffb-ac37-735c97f31031
// Редакция: be8a856efceb1a7fbea2165d746e7f12b02de28966c970587410e3716ad66cf3
import { expect, test } from '@playwright/test';
import { groupPermissions } from '../fixtures/group-notifications/group-management';
import { setOption } from '../fixtures/conferences/group';
import { withReactionMessage } from '../fixtures/group-numbers/rendered-message-reactions';

test('RG-0192 Сохранить прежнюю реакцию при запрете новых', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withReactionMessage(browser, page, testInfo, async (owner, other, name) => {
    await owner.select('🔥');
    await other.item('🔥').click();
    await other.count('🔥', 2);
    const settings = await groupPermissions(page, name);
    await test.step('1. П1 в разрешениях группы выключить «Реакции».', () => setOption(settings.form, 'Реакции', false));
    await test.step('2. Сохранить изменения.', async () => {
      await settings.save.click();
      await expect(settings.form).toBeHidden();
    });
    await test.step('3. П2 открыть меню отмеченного сообщения.', async () => {
      await other.open();
      // Ожидание 1: После шага 3 в меню отсутствует выбор новых реакций. Ранее поставленная 🔥 осталась у сообщения со счётчиком 2.
      await expect(other.menu).toBeVisible();
      await expect.poll(() => other.menu.evaluate(menu => {
        const block = menu.previousElementSibling;
        return [...block?.querySelectorAll('ul') ?? []].filter(list =>
          [...list.classList].some(name => name.startsWith('reactions__')) && list.checkVisibility()).length;
      })).toBe(0);
      await other.count('🔥', 2);
    });
  });
});
