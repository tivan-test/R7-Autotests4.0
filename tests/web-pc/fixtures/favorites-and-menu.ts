import { expect, type Page } from '@playwright/test';

export { withTestCleanup } from '../../../automation/runner/test-cleanup';

export async function openFavorites(page: Page) {
  await page.goto('/chats');
  await page.getByTestId('header-profile-avatar').click();
  // Техдолг: .user-profile; проверен: уникален и работает; нужен testid панели профиля.
  const profile = page.locator('.user-profile');
  await profile.getByText('Перейти в избранное', { exact: true }).click();
  const chat = page.getByTestId('chat-main');
  await expect(chat).toBeVisible();
  await expect(chat.getByTestId('chat-info-panel-favorites-info')
    .getByText('Избранное', { exact: true })).toBeVisible();
  await expect(chat.getByTestId('messages-list')).toBeVisible();
}

function favoritesHistory(page: Page) {
  return page.getByTestId('chat-main').getByTestId('messages-list');
}

export function matchingNoteIds(page: Page, text: string) {
  const fragments = favoritesHistory(page).getByTestId('message-bubble').getByTestId('message-text');
  return fragments.evaluateAll((elements, expected) => elements.flatMap(fragment => {
    if (!fragment.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
    // MessageTemplateFooter renders a direct footer or a wrapper with a hidden status copy.
    const hasClassPrefix = (element: Element, prefix: string) =>
      Array.from(element.classList).some(name => name.startsWith(prefix));
    const isFooter = (element: Element) => hasClassPrefix(element, 'footer__') && (
      element.querySelector('[data-testid="message-status-send-time"], [data-testid="message-status-changed"]') !== null ||
      Array.from(element.children).some(child => hasClassPrefix(child, 'status__'))
    );
    const nodes = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, node => {
      if (!(node instanceof Element)) return NodeFilter.FILTER_ACCEPT;
      const parent = node.parentElement;
      const footerPosition = parent === fragment ||
        (parent?.parentElement === fragment && hasClassPrefix(parent, 'dataContainer__'));
      return footerPosition && isFooter(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    });
    const range = document.createRange();
    let payload = '';
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const child = node;
      const lineBreak = child instanceof HTMLBRElement;
      if (!lineBreak && child.nodeType !== Node.TEXT_NODE) continue;
      const owner = lineBreak ? child : child.parentElement;
      if (!owner?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      if (lineBreak) {
        payload += '\n';
        continue;
      }
      range.selectNodeContents(child);
      if (Array.from(range.getClientRects()).some(rect => rect.width > 0 && rect.height > 0)) {
        payload += child.textContent ?? '';
      }
    }
    if (payload !== expected) return [];
    const id = fragment.closest('[data-testid="message-bubble-wrapper"]')?.id;
    return [id ? CSS.escape(id) : ''];
  }), text);
}

export async function enterNote(page: Page, text: string) {
  await expect.poll(() => matchingNoteIds(page, text)).toEqual([]);
  const editor = page.getByTestId('chat-keyboard-input');
  await editor.click();
  await expect(editor).toHaveAttribute('contenteditable', 'true');
  await expect(editor).not.toHaveClass(/disabled/);
  await editor.fill(text);
}

export async function removeOwnNote(page: Page, text: string) {
  // Поиск может оставаться открытым, поэтому снова выбираем нужный чат.
  await openFavorites(page);
  let matches: string[] = [];
  await expect.poll(async () => {
    matches = await matchingNoteIds(page, text);
    return matches;
  }).toHaveLength(1);
  const [id] = matches;
  expect(id, 'У найденной заметки есть ID сообщения').not.toBe('');
  // Техдолг: #VALUE; проверен: уникален и работает; id MessageTemplateWrapper.
  const row = favoritesHistory(page).getByTestId('message-bubble-wrapper').and(page.locator(`#${id}`));
  const note = row.getByTestId('message-bubble').getByTestId('message-text');
  await expect(note).toBeVisible();
  await expect.poll(() => matchingNoteIds(page, text)).toEqual([id]);
  await note.click({ button: 'right' });
  await page.getByText('Удалить', { exact: true }).click();
  const confirmation = page.getByTestId('modal');
  await expect(confirmation).toContainText('Вы уверены, что хотите удалить это сообщение?');
  await confirmation.getByRole('button', { name: /^Да$/i }).click();
  await expect(confirmation).toBeHidden();
  await expect(favoritesHistory(page)).toBeVisible();
  await expect(row).toHaveCount(0);
  await expect.poll(() => matchingNoteIds(page, text)).toEqual([]);
}

export async function applicationItem(page: Page, name: string) {
  await page.goto('/chats');
  // Техдолг: .js-disk-menu; проверен: уникален и работает; нужен testid кнопки приложений.
  const open = page.locator('.js-disk-menu');
  await open.click();
  // Техдолг: .context-menu__box; проверен: уникален и работает; нужен testid меню приложений.
  const menu = page.locator('.context-menu__box').filter({ visible: true });
  const item = menu.getByText(name, { exact: true });
  await expect(item).toBeVisible();
  return item;
}
