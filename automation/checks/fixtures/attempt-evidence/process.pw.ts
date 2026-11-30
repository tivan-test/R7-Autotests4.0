import { expect, test } from '@playwright/test';
import { normalizeBrowsers } from '../../../runner/browsers';
import { withNativeFileBrowser } from '../../../../tests/web-pc/fixtures/native-file-picker';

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
  await page.setContent('<h1>Parent</h1>');
  await withNativeFileBrowser(browserId, async browser => {
    const context = await browser.newContext();
    try {
      const nativePage = await context.newPage();
      await nativePage.setContent('<h1>Native</h1>');
      await expect(nativePage.getByRole('heading')).toHaveText('Native');
    } finally {
      await context.close();
    }
  }, page);
  await expect(page.getByRole('heading')).toHaveText('Parent');
});
