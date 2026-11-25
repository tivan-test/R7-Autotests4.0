import { expect, type Locator } from '@playwright/test';

export async function cardTitle(row: Locator, filename: string) {
  // Техдолг: .r7DocumentFragment__QFvcN; проверен: уникален и работает; фрагмент R7DocumentMessageItem.
  const title = row.locator('.r7DocumentFragment__QFvcN').getByText(filename, { exact: true });
  await expect(title).toBeVisible();
  const actual = await title.evaluate(el => {
    const heading = el.closest('[class^="title__"]');
    return heading instanceof HTMLElement ? heading.innerText.trim() : '';
  });
  expect(actual).toBe(filename);
  return actual;
}
