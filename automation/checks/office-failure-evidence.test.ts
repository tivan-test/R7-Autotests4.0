import { expect, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { workspace } from '../../tests/web-pc/fixtures/collaborative-documents/revisions/90f2cfeac29c0885/office-workspace';

test('an unready editor retains its real PNG before the caller closes the popup', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<h1>Editor did not load</h1>');
    const images: Buffer[] = [];
    const screenshot = page.screenshot.bind(page);
    const captures: { elapsed: number; error?: string; closed: boolean }[] = [];
    page.screenshot = async options => {
      const started = Date.now();
      try {
        const png = await screenshot(options);
        captures.push({ elapsed: Date.now() - started, closed: page.isClosed() });
        return png;
      } catch (error) {
        captures.push({ elapsed: Date.now() - started, error: String(error), closed: page.isClosed() });
        throw error;
      }
    };
    const info = { async attach(_name: string, options: { body?: Buffer | string; contentType?: string }) {
      if (options.contentType === 'image/png' && Buffer.isBuffer(options.body)) images.push(options.body);
    } };
    // Await natively: nesting Playwright polling in Bun's rejects matcher can delay CDP capture.
    const failure = await workspace(page, 'TEST_owned.xlsx', 'sheet', info).then(() => undefined, (error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('В рамке соответствующего редактора');
    expect(images, JSON.stringify(captures)).toHaveLength(1);
    expect(images[0].subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(page.isClosed()).toBe(false);
  } finally { await browser.close(); }
}, 15_000);
