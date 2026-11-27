import { expect, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { workspace } from '../../tests/web-pc/fixtures/collaborative-documents/revisions/90f2cfeac29c0885/office-workspace';

test('an unready editor retains its real PNG before the caller closes the popup', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<h1>Editor did not load</h1>');
    const images: Buffer[] = [];
    const info = { async attach(_name: string, options: { body?: Buffer | string; contentType?: string }) {
      if (options.contentType === 'image/png' && Buffer.isBuffer(options.body)) images.push(options.body);
    } };
    await expect(workspace(page, 'TEST_owned.xlsx', 'sheet', info)).rejects.toThrow();
    expect(images).toHaveLength(1);
    expect(images[0].subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(page.isClosed()).toBe(false);
  } finally { await browser.close(); }
}, 15_000);
