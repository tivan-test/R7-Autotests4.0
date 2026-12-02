import { expect, type Locator, type Page } from '@playwright/test';
import { withCopiedText } from '../native-clipboard-source';
import { groupMessage } from './rendered-group-message';

export async function requireVisiblePlainGroupMessage(page: Page, text: string) {
  const { row, content } = groupMessage(page, text);
  const readMatches = () => content.evaluateAll((fragments, expected) => fragments.flatMap(fragment => {
    if (!fragment.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
    const hasClassPrefix = (element: Element, prefix: string) =>
      Array.from(element.classList).some(name => name.startsWith(prefix));
    const isFooter = (element: Element) => hasClassPrefix(element, 'footer__') && (
      element.querySelector('[data-testid="message-status-send-time"], [data-testid="message-status-changed"]') !== null ||
      Array.from(element.children).some(child => hasClassPrefix(child, 'status__'))
    );
    // MessageTemplateFooter renders a direct footer or wraps it with a hidden status copy.
    const nodes = fragment.ownerDocument.createTreeWalker(fragment, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, node => {
      if (!(node instanceof Element) || node.parentElement !== fragment) return NodeFilter.FILTER_ACCEPT;
      const wrapsFooter = hasClassPrefix(node, 'dataContainer__') && Array.from(node.children).some(isFooter);
      return isFooter(node) || wrapsFooter ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    });
    const range = fragment.ownerDocument.createRange();
    let payload = '';
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const child = node;
      const lineBreak = child instanceof HTMLBRElement;
      if (!lineBreak && child.nodeType !== Node.TEXT_NODE) continue;
      const owner = lineBreak ? child : child.parentElement;
      if (!owner?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      if (lineBreak) {
        payload += '\n';
      } else {
        range.selectNodeContents(child);
        if (Array.from(range.getClientRects()).some(rect => rect.width > 0 && rect.height > 0)) {
          payload += child.textContent ?? '';
        }
      }
    }
    if (payload !== expected) return [];
    const wrapper = fragment.closest('[data-testid="message-bubble-wrapper"]');
    return [wrapper?.id ? CSS.escape(wrapper.id) : ''];
  }), text);

  const uniqueMessage = 'Одно видимое сообщение группы с точным текстом';
  let matches: string[] = [];
  await expect.poll(async () => {
    matches = await readMatches();
    return matches.length;
  }, { message: uniqueMessage }).toBe(1);
  const [id] = matches;
  expect(id, 'У выбранного сообщения есть ID строки').not.toBe('');
  // Техдолг: #VALUE; проверен: уникален и работает; id MessageTemplateWrapper в списке открытого чата.
  const selected = row.and(page.locator(`#${id}`));
  await expect(selected).toBeVisible();
  await expect.poll(readMatches, { message: uniqueMessage }).toEqual([id]);
  return selected;
}

export async function withGroupMessageClipboard(page: Page, text: string,
  body: (clipboard: { copy(): Promise<void>; paste(): Promise<Locator> }) => Promise<void>) {
  const { editor, menu } = groupMessage(page, text);
  const copy = menu.getByTestId('context-menu-item').and(page.locator('[data-option="copy"]'));

  await expect.poll(() => editor.textContent(), { message: 'Редактор группы пуст перед копированием' }).toBe('');
  const sentinel = 'TEST_Буфер_' + crypto.randomUUID();
  await withCopiedText(page, sentinel, () => body({
    async copy() {
      const context = page.context();
      if (context.browser()?.browserType().name() === 'chromium') {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });
      }
      const selected = await requireVisiblePlainGroupMessage(page, text);
      await selected.getByTestId('message-bubble').click({ button: 'right' });
      await expect(copy, 'Команда «Копировать» в меню выбранного сообщения').toBeVisible();
      await copy.click();
    },
    async paste() {
      await editor.focus();
      await editor.press('ControlOrMeta+v');
      if (await editor.textContent() === sentinel) {
        // The copy command can complete asynchronously. Only replace our confirmed sentinel.
        await expect.poll(async () => {
          const before = await editor.textContent();
          if (before !== sentinel) return before;
          await editor.clear();
          await editor.press('ControlOrMeta+v');
          return editor.textContent();
        }, { timeout: 1500, message: 'После команды «Копировать» в буфере осталась проверочная строка' }).not.toBe(sentinel);
      }
      await expect.poll(() => editor.textContent(), { message: 'Точный текст выбранного сообщения после вставки' }).toBe(text);
      return editor;
    },
  }));
}
