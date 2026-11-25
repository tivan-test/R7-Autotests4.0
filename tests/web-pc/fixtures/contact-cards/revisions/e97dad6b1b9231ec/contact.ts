import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup, openPeerChat } from '../../../chat';
import { participantName, withPair } from '../../../calls-and-stickers/call';
import { ownedGroup } from '../../../conferences/group';

export async function withCommonGroup(browser: Browser, page: Page, testInfo: TestInfo,
  body: (name: string) => Promise<void>) {
  await withPair(browser, page, async second => {
    const group = ownedGroup(page, {});
    await withTestCleanup({ page, testInfo, cleanup: () => group.remove() }, async () => {
      await group.create();
      await group.confirmMembers(second);
      await body(group.name);
    });
  });
}

export async function contactInfo(page: Page) {
  const chat = await openPeerChat(page);
  const info = page.getByTestId('chat-info-panel');
  if (!(await info.isVisible())) {
    // Техдолг: .js-info-panel-switch; проверен: уникален и работает; нужен testid переключателя сведений.
    await page.getByTestId('chat-main').locator('.js-info-panel-switch').click();
  }
  const user = info.getByTestId('chat-info-panel-user-info');
  await expect(user).toBeVisible();
  await expect(info.getByText(participantName(2), { exact: true })).toBeVisible();
  return { info, chat };
}

export function contactChoice(page: Page) {
  return page.getByText('Пересылка контакта', { exact: true }).filter({ visible: true });
}

export function contacts(page: Page) {
  const name = participantName(2);
  // Техдолг: .contacts-list--address-book; проверен: уникален и работает; ContactsSidebarTemplate, нужен testid адресной книги.
  const directory = page.locator('.contacts-list--address-book');
  // Техдолг: .contact-header__name; проверен: уникален и работает; ContactItemTemplate выводит полное имя в строку адресной книги.
  const title = page.locator('.contact-header__name').and(page.getByText(name, { exact: true }));
  const row = directory.getByRole('listitem').filter({ has: title });
  const resultName = page.getByTestId('contact-header-name-search-item').filter({ hasText: name });
  const result = page.getByTestId('search-result-users-list').getByRole('listitem').filter({ has: resultName });
  return { name, row, rowName: row.getByText(name, { exact: true }), result,
    resultName: result.getByTestId('contact-header-name-search-item'), search: page.getByRole('searchbox', { name: 'Поиск', exact: true }) };
}

export function chatHeader(page: Page) {
  // Техдолг: .heading__name; проверен: уникален и работает; BaseHeaderElements. Нужен testid заголовка активной переписки.
  return page.getByTestId('chat-main').locator('.heading__name').filter({ visible: true });
}

export async function withFavorite(browser: Browser, page: Page, testInfo: TestInfo, begin: boolean,
  body: (f: ReturnType<typeof favorites>) => Promise<void>) {
  await withPair(browser, page, async () => {
    const f = favorites(page);
    await expect(f.row.getByTestId('chat-details')).toHaveClass(/\bcontact-private\b/);
    const original = await f.mark.isVisible();
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      await page.goto('/chats');
      await expect(f.row).toBeVisible();
      if (await f.mark.isVisible() !== original) await f.set(original);
      await expect.poll(() => f.mark.isVisible()).toBe(original);
    } }, async () => {
      if (original !== begin) await f.set(begin);
      await expect.poll(() => f.mark.isVisible()).toBe(begin);
      await f.open();
      await body(f);
    });
  });
}

function favorites(page: Page) {
  const row = page.getByTestId('chats-list').getByTestId('chat-item').filter({ has: page.getByTestId('chat-name').getByText(participantName(2), { exact: true }) });
  // Техдолг: .contact-header__favorite-icon; проверен: уникален и работает; ChatItem. Нужна стабильная метка избранного на строке.
  const mark = row.getByTestId('chat-details').locator('.contact-header__favorite-icon').filter({ visible: true });
  const menu = page.getByTestId('context-menu').filter({ visible: true });
  const command = (on: boolean) => menu.getByText(on ? 'В избранные' : 'Удалить из избранных', { exact: true });
  const open = () => row.click({ button: 'right' });
  return { row, mark, menu, command, open, async set(on: boolean) {
    await open();
    await command(on).click();
    await expect.poll(() => mark.isVisible()).toBe(on);
  } };
}
