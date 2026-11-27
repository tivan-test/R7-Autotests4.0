import { expect, type Locator } from '@playwright/test';
import type { FileKind } from '../../collaborative-file';

export async function cardTitle(row: Locator, filename: string, kind: FileKind | 'doc') {
  await expect(row).toHaveAttribute('data-option', 'r7-document');
  // Техдолг: .r7DocumentFragment__QFvcN; проверен: уникален и работает; фрагмент MessageFragmentR7Document.
  const fragment = row.locator('.r7DocumentFragment__QFvcN').filter({ has: row.page().getByText(filename, { exact: true }) });
  const title = fragment.getByText(filename, { exact: true });
  await expect(title).toBeVisible();
  const actual = await title.evaluate(el => {
    const heading = el.closest('[class^="title__"]');
    return heading instanceof HTMLElement ? heading.innerText.trim() : '';
  });
  expect(actual).toBe(filename);
  // Техдолг: .fileIconByMimeType__yk8fv; проверен: уникален и работает; значок R7FileTypeIcon того же фрагмента.
  const icon = fragment.locator('.fileIconByMimeType__yk8fv');
  await expect(icon).toBeVisible();
  const typeIcon = {
    doc: /\btext__nH7Rd\b/,
    sheet: /\btable__xdtXv\b/,
    slides: /\bpresentation__HGq04\b/,
  }[kind];
  await expect(icon).toHaveClass(typeIcon);
  return actual;
}

export async function expectOfficeCaption(row: Locator, text: string) {
  const caption = row.getByTestId('message-text');
  await expect(caption).toBeVisible();
  await expect.poll(() => caption.evaluate(element => {
    const body = element.cloneNode(true) as HTMLElement;
    for (const data of body.querySelectorAll('[class*="metadataFragment__"], [class*="dataContainer__"]')) data.remove();
    for (const br of body.querySelectorAll('br')) br.replaceWith('\n');
    return body.textContent;
  })).toBe(text);
}
