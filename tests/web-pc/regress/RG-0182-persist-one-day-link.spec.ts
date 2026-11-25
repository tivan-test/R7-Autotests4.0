// Источник: Ввод ручных tests, строка c3923a0e-e160-4842-8ae4-cd3ecd62dd7e
// Редакция: c65d5f3526b35d1f5da1092378c7a81e03b5ae9f942c98e11f340ba799e5f21f
import { expect, test } from '@playwright/test';
import { withInvitedGroup } from '../fixtures/group-invitations/invited-group';
import { linkSettings, afterLinkSave } from '../fixtures/group-links/revisions/5e2f0f3f2ad17695/link';

test('RG-0182 Сохранить срок «1 день» для действующей ссылки', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false }, async f => {
    await f.invite.close();
    const edit = await linkSettings(page, f.name);
    await expect(edit.current).toHaveText(/^без срока$/i);
    await test.step('1. Выбрать «1 день».', () => edit.choose('1 день'));
    const recorded = await test.step('2. Записать показанное время окончания.', async () => {
      await expect(edit.until).toBeVisible();
      await expect(edit.until).toHaveText(/\d.*\d:\d{2}/);
      return (await edit.until.innerText()).trim();
    });
    await test.step('3. Сохранить изменение.', () => edit.save.click());
    await test.step('4. Если открыта общая форма, сохранить и её.', () => afterLinkSave(page));
    await test.step('5. Вновь открыть «Доступ по ссылке».', async () => {
      await page.goto('/chats');
      const saved = await linkSettings(page, f.name);
      // Ожидание 1: После шага 5 выбран срок «1 день», дата и время окончания совпадают с сохранёнными.
      await expect(saved.current).toHaveText(/^1 день$/i);
      await expect(saved.until).toHaveText(recorded);
    });
  });
});
