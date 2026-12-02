// Источник: Ввод ручных tests, строка 9a1fe1a6-4e37-4a30-88d3-b4f46f239be3
// Редакция: f81912842dc003d3ec7f4ff60ba91801f2f395a594f4f73136d4c8a0923a97a5
import { expect, test } from '@playwright/test';
import { timedInvitation, linkSettings, minuteFormats } from '../fixtures/group-links/revisions/5e2f0f3f2ad17695/link';

test('RG-0178 Проверить окончание двухчасового срока приглашения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await timedInvitation(browser, page, testInfo, false, async f => {
    const recorded = await test.step('1. Прочитать ограничение срока в «Приглашение».', async () => {
      const text = f.invite.modal.getByText(/Доступ по ссылке будет предоставлен до/i);
      await expect(text).toBeVisible();
      return (await text.innerText()).trim();
    });
    await test.step('2. Закрыть его.', async () => {
      await f.invite.close();
      // Ожидание 1: После шага 2 приглашение показывает ограниченный срок доступа.
      await expect(f.invite.modal).toBeHidden();
      expect(recorded).toMatch(/Доступ по ссылке будет предоставлен до.+\d/i);
    });
    const edit = await test.step('3. В информации о группе открыть «Настройки группы» → «Доступ по ссылке».', () => linkSettings(page, f.name));
    await test.step('4. Посмотреть срок окончания.', async () => {
      // Ожидание 2: После шага 4 окончание соответствует времени создания плюс 2 часа с точностью до минуты, показанной приложением.
      await expect(edit.current).toHaveText(/^2 часа$/i);
      await expect(edit.until).toBeVisible();
      const displayed = (await edit.until.innerText()).trim().toLowerCase();
      expect(await minuteFormats(page, f.createdAt + 120*60_000)).toContain(displayed);
      expect(recorded.toLowerCase()).toContain(displayed);
    });
  });
});
