import type { Page } from '@playwright/test';
import { applicationLocation } from './application';

export async function applicationLandingState(page: Page, origins: string[], marker: RegExp) {
  const before = page.url();
  const visible = await page.getByText(marker).filter({ visible: true }).count() > 0;
  const url = new URL(page.url());
  return {
    applicationRoute: before === url.href && origins.some(origin => applicationLocation(url, origin)) &&
      !/(?:^|\/)(?:authorization|oauth2?|sso)(?:\/|$)/i.test(url.pathname),
    visibleInterface: visible,
  };
}
