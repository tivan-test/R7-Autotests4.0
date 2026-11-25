// Источник: Ввод ручных tests, строка c3923a0e-e160-4842-8ae4-cd3ecd62dd7e
// Редакция: c65d5f3526b35d1f5da1092378c7a81e03b5ae9f942c98e11f340ba799e5f21f
import { expect, test, type Locator } from '@playwright/test';
import { appendFileSync } from 'node:fs';
import { withInvitedGroup } from '../fixtures/group-invitations/invited-group';
import { linkSettings, afterLinkSave } from '../fixtures/group-links/revisions/5e2f0f3f2ad17695/link';

// Read the visible date/time from the active settings form, including the current edit view.
async function shownDeadline(form:Locator) {
  const text=await form.innerText();
  const stamp=/\b(?:\d{1,4}[./-]\d{1,2}[./-]\d{2,4})[,\s]+\d{1,2}:\d{2}(?:\s*[AP]M)?\b/gi;
  const values=[...new Set(text.match(stamp)??[])];
  return values.length===1 ? values[0].replace(/\s+/g,' ').trim() : '';
}

test('RG-0182 Сохранить срок «1 день» для действующей ссылки', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: true, extension: false }, async f => {
    await f.invite.close();
    const edit = await linkSettings(page, f.name);
    await expect(edit.current).toHaveText(/^без срока$/i);
    await test.step('1. Выбрать «1 день».', () => edit.choose('1 день'));
    const recorded = await test.step('2. Записать показанное время окончания.', async () => {
      if (!(await shownDeadline(edit.form)) && await edit.pencil.isVisible()) {
        // The same button toggles between editing and the duration summary.
        await edit.pencil.click();
      }
      try {
        await expect.poll(() => shownDeadline(edit.form), {message:'Шаг 2. После выбора 1 дня в видимой форме должна быть дата и время окончания.'}).not.toBe('');
      } finally {
        const label=process.env.R7_DRAFT_EVIDENCE;
        if (process.env.R7_DRAFT_WAVE==='wave-19' && label && /^[a-z0-9-]+$/.test(label)) {
          const visible=await edit.form.innerText();
          const facts={selectedOneDay:/1\s+день/i.test(visible), durationControl:await edit.current.isVisible(),
            readOnlyDeadline:await edit.until.isVisible(), pencil:await edit.pencil.isVisible(),
            hasVisibleDate:/\b\d{1,4}[.\/-]\d{1,2}[.\/-]\d{2,4}\b/.test(visible),
            hasVisibleTime:/\b\d{1,2}:\d{2}\b/.test(visible),saveEnabled:await edit.save.isEnabled()};
          appendFileSync('/app/diagnostic-results/'+label+'.deadline.jsonl',JSON.stringify(facts)+'\n',{mode:0o600});
        }
      }
      return shownDeadline(edit.form);
    });
    await test.step('3. Сохранить изменение.', () => edit.save.click());
    await test.step('4. Если открыта общая форма, сохранить и её.', () => afterLinkSave(page));
    await test.step('5. Вновь открыть «Доступ по ссылке».', async () => {
      await page.goto('/chats');
      const saved = await linkSettings(page, f.name);
      // Ожидание 1: После шага 5 выбран срок «1 день», дата и время окончания совпадают с сохранёнными.
      await expect(saved.current).toBeVisible();
      await expect(saved.current).toHaveText(/^1 день$/i);
      await expect(saved.until).toBeVisible();
      await expect.poll(() => shownDeadline(saved.form)).not.toBe('');
      expect(await shownDeadline(saved.form)).toBe(recorded);
    });
  });
});
