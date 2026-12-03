import { expect, test } from '@playwright/test';
import { normalizeBrowsers } from '../../../runner/browsers';
import { nativePicker, withNativeFileBrowser, withNativePage } from '../../../../tests/web-pc/fixtures/native-file-picker';
import type { Page } from '@playwright/test';

test('SM-0000 setup context', async ({ page }) => {
  await page.setContent('<h1>Setup</h1>');
  await expect(page.getByRole('heading')).toHaveText('Setup');
});

test('SM-0001 product retry and contexts', { tag: '@smoke' }, async ({ browser, page }, info) => {
  await page.setContent('<h1>Product</h1>');
  const second = await browser.newContext();
  try {
    const peer = await second.newPage();
    await peer.setContent('<h1>Peer</h1>');
    await expect(peer.getByRole('heading')).toHaveText('Peer');
    await expect(page.getByRole('heading')).toHaveText('Product');
    expect(info.retry).toBe(1);
  } finally {
    await second.close();
  }
});

test('SM-0002 separate native picker browser', { tag: '@smoke' }, async ({ page }, info) => {
  const [browserId] = normalizeBrowsers(info.project.name);
  const baseURL = 'http://native.invalid';
  await page.route(baseURL + '/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Parent</h1>' }));
  await page.goto(baseURL);
  await page.evaluate(() => localStorage.setItem('native-fixture', 'source-state'));
  await withNativeFileBrowser(browserId, async (browser, native) => {
    let initial: Page | undefined;
    await withNativePage(browser, { browserId, baseURL }, async nativePage => {
      initial = nativePage;
      await nativePage.setContent('<input type="file"><h1>Calibration</h1>');
      await nativePicker(native).verifyAndCancel(nativePage.locator('input'), () => {});
    });
    await withNativePage(browser, { browserId, baseURL, source: page }, async nativePage => {
      if (browserId === 'webkit') expect(nativePage).toBe(initial);
      await nativePage.route(baseURL + '/**', route => route.fulfill({ contentType: 'text/html', body: '<input type="file"><h1>Native</h1>' }));
      await nativePage.goto('/target');
      expect(await nativePage.evaluate(() => localStorage.getItem('native-fixture'))).toBe('source-state');
      await nativePicker(native).verifyAndCancel(nativePage.locator('input'), () => {});
    });
  }, page, info, baseURL);
  await expect(page.getByRole('heading')).toHaveText('Parent');
});
