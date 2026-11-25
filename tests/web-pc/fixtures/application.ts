import { expect, type Page } from '@playwright/test';

export { withTestCleanup } from '../../../automation/runner/test-cleanup';

export async function applicationItem(page: Page, name: string) {
  await page.goto('/chats');
  // Техдолг: .js-disk-menu; проверен: уникален и работает; нужен testid кнопки меню приложений.
  const toggle = page.locator('.js-disk-menu');
  await toggle.click();
  // Техдолг: .context-menu__box; проверен: уникален и работает; нужен testid меню приложений.
  const menu = page.locator('.context-menu__box').filter({ visible: true });
  await expect(menu).toBeVisible();
  const item = menu.getByText(name, { exact: true });
  await expect(item).toBeVisible();
  return item;
}

export function applicationLocation(url: URL, origin: string) {
  return url.origin === origin && !/(?:^|\/)(?:callback|login|signin|authorize)(?:\/|$)/i.test(url.pathname);
}

export async function expectHealthyPage(page: Page) {
  const errorTitle = /(?:[45]\d\d\b|ошибка|error|bad gateway|service unavailable)/i;
  await expect(page).not.toHaveTitle(errorTitle);
  const errorHeading = page.getByRole('heading', {
    name: /^(?:[45]\d\d\b|ошибка(?: загрузки)?|страница недоступна|не уда[её]тся получить доступ|bad gateway|service unavailable)/i,
  }).filter({ visible: true });
  await expect(errorHeading).toHaveCount(0);
}
