import { expect, type Locator } from '@playwright/test';

export async function requireExtensionNumberOff(scope: Locator) {
  const label = scope.getByTestId('extension-number-switch-wrapper');
  await expect(label, 'Ручной шаг требует переключатель добавочного номера').toHaveCount(1);
  await expect(label).toBeVisible();
  await expect(label.getByText('Добавочный номер', { exact: true })).toBeVisible();
  // The actual control is a styled checkbox inside this visible label.
  const control = label.getByLabel('Добавочный номер', { exact: true });
  await expect(control).toHaveCount(1);
  await expect(control).toBeEnabled();
  if (await control.isChecked()) await label.click();
  await expect(control).not.toBeChecked();
}
