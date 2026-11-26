import { expect, type Locator } from '@playwright/test';

export async function expectDiagramCard(row: Locator, filename: string) {
  await expect(row).toHaveAttribute('data-option', 'r7-document');
  // Техдолг: .r7DocumentFragment__QFvcN; проверен: уникален и работает; штатный MessageFragmentR7Document.
  const fragment = row.locator('.r7DocumentFragment__QFvcN');
  // Техдолг: .title__ncK0H; проверен: уникален и работает; MessageTemplateDocument.Title.
  const title = fragment.locator('.title__ncK0H');
  // Техдолг: .scheme__xNCZg; проверен: уникален и работает; MIME-категория R7FileTypeIcon.
  const icon = fragment.locator('.scheme__xNCZg');
  await expect(fragment).toHaveCount(1);
  await expect(title).toHaveText(filename);
  await expect(title).toBeVisible();
  await expect(icon).toBeVisible();
  expect(await icon.evaluate(el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))).toBe(true);
  expect(await title.evaluate(el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))).toBe(true);
}
