import type { Page, TestInfo } from '@playwright/test';

export async function retainEditorFailure(page: Page, info?: Pick<TestInfo, 'attach'>) {
  if (!info || page.isClosed()) return;
  await info.attach('editor-before-close', { body: await page.screenshot({ timeout: 2000 }), contentType: 'image/png' });
}
