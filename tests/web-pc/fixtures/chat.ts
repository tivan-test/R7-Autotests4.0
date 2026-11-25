import { expect, type Locator, type Page } from '@playwright/test';

export { withTestCleanup } from '../../../automation/runner/test-cleanup';

export const attachmentLabels = [
  'Документ для совместной работы', 'Фото или видео', 'Файл', 'Аудиофайл', 'Точка на карте',
] as const;

export const collaborativeLabels = [
  'Создать документ', 'Создать таблицу', 'Создать презентацию', 'Создать схему',
  'Загрузить документ с устройства',
] as const;

export async function openPeerChat(page: Page) {
  const peerName = process.env.R7_USER2_FULL_NAME?.trim();
  if (!peerName) throw Error('Для адресного выбора чата укажите отображаемое имя тестового П2.');
  await page.goto('/chats');
  const chat = page.getByTestId('chats-list').getByTestId('chat-item').filter({
    has: page.getByTestId('chat-name').getByText(peerName, { exact: true }),
  });
  await expect(chat).toHaveCount(1);
  await expect(chat.getByTestId('chat-name')).toHaveText(peerName);
  await expect(chat.getByTestId('chat-details')).toHaveClass(/\bcontact-private\b/);
  await chat.click();
  await expect(chat).toHaveAttribute('data-state', 'active');
  const main = page.getByTestId('chat-main');
  const input = page.getByTestId('chat-keyboard-input');
  await expect(main).toBeVisible();
  await expect(input).toBeVisible();
  await expect(input).toHaveText('');
  return {
    page, chat, input, chatUrl: page.url(), history: main.getByTestId('messages-list'),
    attachment: page.getByTestId('chat-keyboard-attachment-button'),
  };
}

export type PeerChat = Awaited<ReturnType<typeof openPeerChat>>;

export const visibleMenuItems = (page: Page) =>
  page.getByTestId('context-menu').getByTestId('context-menu-item').filter({ visible: true });

export const menuOption = (page: Page, name: string) =>
  visibleMenuItems(page).getByText(name, { exact: true }).filter({ visible: true });

export async function assertSameChat(chat: PeerChat) {
  await expect(chat.page).toHaveURL(chat.chatUrl);
  await expect(chat.chat).toHaveAttribute('data-state', 'active');
  await expect(chat.input).toBeVisible();
  await expect(chat.input).toHaveText('');
}

export async function dismissMenus(chat: PeerChat) {
  await expect(chat.history).toBeVisible();
  const blank = await chat.history.evaluate(area => {
    const { left, top, width, height } = area.getBoundingClientRect();
    for (const x of [8, width - 8, width / 2]) {
      for (const y of [8, height - 8, height / 2, height / 4, height * 0.75]) {
        if (x > 0 && y > 0 && document.elementFromPoint(left + x, top + y) === area) return { x, y };
      }
    }
    throw Error('В истории не найдено свободное место для закрытия меню.');
  });
  await chat.history.click({ position: blank });
  for (const label of [...attachmentLabels, ...collaborativeLabels]) {
    await expect(menuOption(chat.page, label)).toBeHidden();
  }
  await assertSameChat(chat);
}

export async function openAttachment(chat: PeerChat) {
  const option = menuOption(chat.page, attachmentLabels[0]);
  await expect(option).toBeHidden();
  await chat.attachment.click();
  await expect(option).toBeVisible();
  return option;
}

export async function openCollaborativeMenu(chat: PeerChat) {
  const option = await openAttachment(chat);
  await option.hover();
  await expect(menuOption(chat.page, collaborativeLabels[0])).toBeVisible();
}

export function sharedDocumentDialog(page: Page, title: string): Locator {
  // Техдолг: .popup--confirmation; проверен: уникален и работает; нужен testid окна создания файла.
  return page.locator('.popup--confirmation').filter({ has: page.getByText(title, { exact: true }), visible: true });
}
