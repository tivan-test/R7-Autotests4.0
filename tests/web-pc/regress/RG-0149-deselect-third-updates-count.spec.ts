// Источник: Ввод ручных tests, строка 8ea1a0b3-c496-452b-b9f1-3b9f986b0171
// Редакция: 3dcafbdce2e865b8b42674c06085953a3542f4a883d87af82da6b3a46f3d89fa
import { expect, test } from '@playwright/test';
import { appendFileSync } from 'node:fs';
import { withMembers } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { thirdName } from '../fixtures/conferences/group';

test('RG-0149 Снять последнего выбранного участника', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withMembers(page,testInfo,browser,3,async (f,ui) => {
    const name=thirdName(); await f.select(name); await ui.selection([name]);
    const row=f.nameRow(name);
    await test.step('1. Найти П3 в списке и ещё раз нажать его выделенную строку.', async () => {
      await expect(row).toHaveAttribute('data-state','checked'); await row.click();
      // Ожидание 1: После шага 1 имя П3 исчезло из выбранных, в списке его строка больше не выделена. Счётчик равен 0.
      await expect(row).toBeVisible(); await expect(row).not.toHaveAttribute('data-state','checked');
      await expect(ui.chip(name)).toBeHidden(); await expect(ui.chips).toHaveCount(0);
      const label = process.env.R7_DRAFT_EVIDENCE;
      if (process.env.R7_DRAFT_WAVE === 'wave-35' && label && /^[a-z0-9-]+$/.test(label)) {
        const text = await f.form.innerText();
        const facts = { checked: await row.getAttribute('data-state') === 'checked', chips: await ui.chips.count(),
          counters: await ui.count.count(), countersVisible: await ui.count.isVisible(),
          renderedZero: /(?:^|[^\d])0(?:[^\d]|$)/.test(text), renderedStandaloneZero: await f.form.getByText('0',{exact:true}).filter({visible:true}).count() };
        appendFileSync('/app/diagnostic-results/'+label+'.count.jsonl', JSON.stringify(facts)+'\n',{mode:0o600});
      }
      await expect(ui.count).toBeVisible(); await expect(ui.count).toHaveText('0');
    });
  });
});
