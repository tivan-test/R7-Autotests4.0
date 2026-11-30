import { expect, type Page } from '@playwright/test';

export async function withCopiedText(page: Page, text: string, body: () => Promise<void>) {
  const local = await page.context().newPage();
  try {
    const url = 'https://r7-clipboard-source.invalid/' + crypto.randomUUID();
    await local.route(url, route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><meta charset="utf-8"><label>Источник буфера<textarea id="clipboard-source"></textarea></label>',
    }));
    await local.goto(url);
    const source = local.getByRole('textbox', { name: 'Источник буфера' });
    await local.bringToFront();
    await source.fill(text);
    await source.press('ControlOrMeta+a');
    await source.press('ControlOrMeta+c');
    await source.clear();
    await source.press('ControlOrMeta+v');
    await expect(source, 'Текст в буфере подтверждён контрольной вставкой').toHaveValue(text);
    await page.bringToFront();
    await body();
  } finally {
    await local.close();
  }
}
