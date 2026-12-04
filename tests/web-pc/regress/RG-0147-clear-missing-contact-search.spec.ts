// Источник: Ввод ручных tests, строка 5bca0d92-d866-4901-a7e7-cd17b4cd3579
// Редакция: fe1a0ee4df829d3d4e34b1e168c6e244fd762dd63dbfdc2bace92df9295aa6a4
import { expect, test } from '@playwright/test';
import { withMembers,missing } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { expectNoMatchingContacts, revealUnfilteredContact } from '../fixtures/selected-members/reveal-contact';

test('RG-0147 Очистить поиск участников группы и восстановить список контактов', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withMembers(page,testInfo,browser,2,async (f) => {
    const p2=participantName(2);
    await revealUnfilteredContact(f.form, f.search, f.nameRow(p2));
    await f.search.fill(missing); await expectNoMatchingContacts(f.form);
    await test.step('1. Нажать крестик в поле поиска.', async () => {
      await f.form.getByTestId('add-participants-search-clear-button').click();
      // Ожидание 1: После шага 1 поле очищено, снова отображается список контактов.
      await expect(f.search).toHaveValue(''); await revealUnfilteredContact(f.form, f.search, f.nameRow(p2));
    });
  });
});
