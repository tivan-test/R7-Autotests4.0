import { expect, type Locator } from '@playwright/test';

export async function advanceToParticipants(wizard:{form:Locator;next:Locator;search:Locator;chips:Locator}) {
  await wizard.next.click();
  for(const label of ['Внешняя ссылка','Добавочный номер']) {
    const option=wizard.form.getByLabel(label,{exact:true});
    if(await option.isChecked()) await wizard.form.getByText(label,{exact:true}).click();
    await expect(option).not.toBeChecked();
  }
  await wizard.next.click();
  await expect(wizard.form.getByText('Разрешения',{exact:true})).toBeVisible();
  await wizard.next.click();
  await expect(wizard.search).toBeEditable();
  await expect(wizard.chips).toHaveCount(0);
}
