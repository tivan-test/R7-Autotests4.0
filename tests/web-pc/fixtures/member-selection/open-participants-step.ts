import { expect, type Locator } from '@playwright/test';

export async function openParticipantsStep(wizard: { next: Locator; form: Locator; search: Locator; chips: Locator }) {
  await wizard.next.click();
  await expect(wizard.form.getByLabel('Внешняя ссылка',{ exact:true })).toBeAttached();
  await wizard.next.click();
  await expect(wizard.form.getByText('Разрешения',{ exact:true })).toBeVisible();
  await wizard.next.click();
  await expect(wizard.search).toBeEditable();
  await expect(wizard.chips).toHaveCount(0);
}
