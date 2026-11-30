import { expect, test } from 'bun:test';
import { chromium, firefox, webkit, expect as pwExpect, type Page } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../runner/browsers';
import { channelWizard } from '../../tests/web-pc/fixtures/call-history/group-channel-form';
import { pasteGroupDescription } from '../../tests/web-pc/fixtures/creation-options/paste-group-description';
import { requireVisiblePlainGroupMessage, withGroupMessageClipboard } from '../../tests/web-pc/fixtures/group-messages/copy-to-group-editor';
import { withCopiedText } from '../../tests/web-pc/fixtures/native-clipboard-source';

const engines = { chromium, firefox, webkit };
const clipboardTest = process.env.R7_TEST_CLIPBOARD_PAIR === '1' ? test.serial : test.skip;
const appUrl = 'https://clipboard.invalid/chats';
const messageText = 'TEST_Копия_выбранный текст';
const descriptionText = 'А'.repeat(220);

async function withClipboardBrowser(id: typeof coreBrowserIds[number], body: (page: Page) => Promise<void>) {
  if (process.platform !== 'linux') throw Error('Run the clipboard contract in an isolated Linux Playwright runtime.');
  const profile = browserProfile(id, {});
  const browser = await engines[profile.engine].launch({ channel: profile.channel });
  try {
    console.log('R7_CLIPBOARD_BROWSER', JSON.stringify({ ...profile, version: browser.version() }));
    const context = await browser.newContext();
    try {
      await body(await context.newPage());
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

async function showFixture(page: Page, html: string) {
  await page.route(appUrl, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><meta charset="utf-8">' + html,
  }));
  await page.goto(appUrl);
}

async function showMessages(page: Page) {
  await showFixture(page, `
    <main data-testid="chat-main">
      <section data-testid="messages-list">
        ${[
          ['selected-message', messageText, '12:00'],
          ['suffix-decoy', messageText + ' — другая строка', '12:01'],
          ['metadata-decoy', 'Другое сообщение', messageText],
        ].map(([id, text, status]) => {
          const statusMarkup = `<div class="status__I8cpu"><span data-testid="message-status-send-time">${status}</span></div>`;
          const footer = `<div class="dataContainer__c5VV5"><div class="hidden__OmoQC" style="visibility:hidden">${statusMarkup}</div><div class="footer__tUOnk default__vGne9">${statusMarkup}</div></div>`;
          return `<article id="${id}" data-testid="message-bubble-wrapper">
            <div data-testid="message-bubble"><div data-testid="message-text">${text}${footer}</div></div>
          </article>`;
        }).join('')}
      </section>
      <div data-testid="chat-keyboard-input" contenteditable="true" role="textbox"></div>
    </main>
    <div data-testid="context-menu" hidden><button data-testid="context-menu-item" data-option="copy">Копировать</button></div>
    <button data-testid="context-menu-item" data-option="copy">Копировать вне меню</button>
    <template id="removed-control"></template>
    <script>
      const menu = document.querySelector('[data-testid="context-menu"]');
      const [copy, decoy] = document.querySelectorAll('[data-option="copy"]');
      let selected;
      for (const bubble of document.querySelectorAll('[data-testid="message-bubble"]')) {
        bubble.addEventListener('contextmenu', event => {
          event.preventDefault();
          if (event.isTrusted) {
            selected = bubble.querySelector('[data-testid="message-text"]').firstChild;
            menu.hidden = false;
          }
        });
      }
      copy.addEventListener('click', event => {
        if (event.isTrusted) {
          const padding = copy.dataset.copyPadding ?? '';
          void navigator.clipboard.writeText(padding + selected.textContent + padding);
        }
        menu.hidden = true;
      });
      decoy.addEventListener('click', event => {
        if (event.isTrusted) void navigator.clipboard.writeText('TEST_копия из постороннего меню');
      });
    </script>
  `);
}

async function showDescription(page: Page) {
  await showFixture(page, `
    <button id="open">Создать</button>
    <form class="popup--group-settings" hidden>
      <h1>Создание группы</h1>
      <textarea placeholder="Описание группы (опционально)" maxlength="220"></textarea>
      <div><span class="js-group-desc-length">0</span> / 220</div>
    </form>
    <script>
      document.querySelector('#open').onclick = () => document.querySelector('form').hidden = false;
      const description = document.querySelector('textarea');
      description.addEventListener('input', () => {
        document.querySelector('.js-group-desc-length').textContent = description.value.length;
      });
    </script>
  `);
  const wizard = channelWizard(page);
  await wizard.open();
  return wizard;
}

type ClipboardEventRecord = {
  type: string;
  target: string;
  isTrusted: boolean;
  text?: string;
  inputType?: string;
  textBefore?: string;
};

async function observeClipboard(page: Page) {
  const events: ClipboardEventRecord[] = [];
  await page.context().exposeBinding('observeClipboardEvent', (_source, event: ClipboardEventRecord) => {
    events.push(event);
  });
  await page.context().addInitScript(() => {
    const observe = (window as unknown as {
      observeClipboardEvent(event: ClipboardEventRecord): Promise<void>;
    }).observeClipboardEvent;
    const record = (event: Event) => {
      const node = event.target;
      const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
      const control = element?.closest('[data-testid], [placeholder], #clipboard-source');
      if (!control) return;
      const target = control.getAttribute('data-testid') ?? control.getAttribute('placeholder') ?? control.id;
      if (!target) return;
      if (event instanceof InputEvent && event.inputType !== 'insertFromPaste') return;
      if (event.type === 'click' && !control.matches('[data-option="copy"]')) return;
      void observe({
        type: event.type,
        target,
        isTrusted: event.isTrusted,
        text: event instanceof ClipboardEvent && event.type === 'paste' ?
          event.clipboardData?.getData('text/plain') : undefined,
        inputType: event instanceof InputEvent ? event.inputType : undefined,
        textBefore: event.type === 'paste' ?
          (control instanceof HTMLTextAreaElement ? control.value : control.textContent ?? '') : undefined,
      });
    };
    for (const type of ['copy', 'paste', 'input', 'click']) document.addEventListener(type, record, true);
  });
  return events;
}

async function refusal(body: () => Promise<unknown>) {
  try {
    await body();
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return error.message;
  }
}

async function expectRefusal(body: () => Promise<unknown>, reason: string) {
  expect(await refusal(body)).toContain(reason);
}

function pasteEvents(events: ClipboardEventRecord[], target: string) {
  return events.filter(event => event.target === target && event.type === 'paste');
}

function expectPastes(events: ClipboardEventRecord[], target: string, texts: string[], inserted: boolean) {
  const insertions = events.filter(event => event.target === target && event.type === 'input');
  expect(pasteEvents(events, target)).toEqual(texts.map(text => expect.objectContaining({
    isTrusted: true, text, textBefore: '',
  })));
  const expectedInsertion = expect.objectContaining({ isTrusted: true, inputType: 'insertFromPaste' });
  expect(insertions).toEqual(inserted ? texts.map(() => expectedInsertion) : []);
}

function expectSource(events: ClipboardEventRecord[], text: string) {
  expect(events.filter(event => event.target === 'clipboard-source' && event.type === 'copy')).toEqual([
    expect.objectContaining({ isTrusted: true }),
  ]);
  expectPastes(events, 'clipboard-source', [text], true);
}

function expectMessagePaste(events: ClipboardEventRecord[], text: string) {
  const sentinel = pasteEvents(events, 'clipboard-source')[0]?.text;
  expect(sentinel).toMatch(/^TEST_Буфер_/u);
  expectSource(events, sentinel!);
  const attempts = pasteEvents(events, 'chat-keyboard-input');
  expect(attempts.length).toBeGreaterThan(0);
  expectPastes(events, 'chat-keyboard-input', [...attempts.slice(0, -1).map(() => sentinel!), text], true);
  expect(events.filter(event => event.type === 'click')).toEqual([
    expect.objectContaining({ target: 'context-menu-item', isTrusted: true }),
  ]);
}

async function replaceSelectedMessage(page: Page, text: string) {
  await page.locator('#selected-message').getByTestId('message-text').evaluate((fragment, value) => {
    const payload = fragment.firstChild;
    if (!(payload instanceof Text)) throw Error('Expected the plain message to have a direct text node.');
    payload.data = value;
  }, text);
}

async function copyMessageToEditor(page: Page, text: string) {
  await withGroupMessageClipboard(page, text, async ({ copy, paste }) => {
    await copy();
    await paste();
  });
}

for (const id of coreBrowserIds) {
  clipboardTest(`CLIP-MESSAGE ${id}: rejects missing and inactive copy controls, then pastes the exact selected message`, async () => {
    await withClipboardBrowser(id, async page => {
      const events = await observeClipboard(page);
      await showMessages(page);
      const editor = page.getByTestId('chat-keyboard-input');
      const menu = page.getByTestId('context-menu');
      const copy = menu.getByTestId('context-menu-item');
      const decoy = page.getByRole('button', { name: 'Копировать вне меню' });
      const removed = page.locator('#removed-control');

      await copy.evaluate(button => document.querySelector('template')!.content.append(button));
      await pwExpect(decoy).toBeVisible();
      await expectRefusal(() => copyMessageToEditor(page, messageText), 'Команда «Копировать» в меню выбранного сообщения');
      const sentinel = events.find(event => event.target === 'clipboard-source' && event.type === 'paste')?.text;
      expect(sentinel).toMatch(/^TEST_Буфер_/u);
      await pwExpect(editor).toHaveText('');
      await page.bringToFront();
      await editor.press('ControlOrMeta+v');
      await pwExpect(editor).toHaveText(sentinel!);
      expectSource(events, sentinel!);
      expectPastes(events, 'chat-keyboard-input', [sentinel!], true);
      expect(events.filter(event => event.type === 'click')).toHaveLength(0);
      console.log('R7_CLIPBOARD_MESSAGE_MISSING', id, JSON.stringify(events.splice(0)));
      await editor.clear();

      await removed.evaluate(template => {
        const original = (template as HTMLTemplateElement).content.firstElementChild!;
        document.querySelector('[data-testid="context-menu"]')!.append(original.cloneNode(true));
      });
      await expectRefusal(() => copyMessageToEditor(page, messageText), 'в буфере осталась проверочная строка');
      const stale = await editor.textContent();
      expect(stale).toMatch(/^TEST_Буфер_/u);
      expect(stale).not.toBe(sentinel);
      expectSource(events, stale!);
      const inactivePastes = pasteEvents(events, 'chat-keyboard-input');
      expect(inactivePastes.length).toBeGreaterThan(0);
      expectPastes(events, 'chat-keyboard-input', inactivePastes.map(() => stale!), true);
      expect(events.filter(event => event.type === 'click')).toEqual([
        expect.objectContaining({ target: 'context-menu-item', isTrusted: true }),
      ]);
      console.log('R7_CLIPBOARD_MESSAGE_INACTIVE', id, JSON.stringify(events.splice(0)));
      await editor.clear();

      await copy.evaluate(button => button.replaceWith(document.querySelector('template')!.content));
      const nextMessage = 'TEST_Копия_новый текст';
      for (const text of [messageText, nextMessage]) {
        if (text === nextMessage) await replaceSelectedMessage(page, text);
        await copyMessageToEditor(page, text);
        expectMessagePaste(events, text);
        console.log('R7_CLIPBOARD_MESSAGE_RESTORED', id, JSON.stringify(events.splice(0)));
        await editor.clear();
      }
    });
  }, 60_000);

  clipboardTest(`CLIP-MESSAGE ${id}: uses the exact direct-text message on independent owner and peer pages`, async () => {
    await withClipboardBrowser(id, async page => {
      page.setDefaultTimeout(5000);
      const events = await observeClipboard(page);
      await showMessages(page);
      const editor = page.getByTestId('chat-keyboard-input');
      const menu = page.getByTestId('context-menu');
      const peerContext = await page.context().browser()!.newContext();
      try {
        const peer = await peerContext.newPage();
        await showMessages(peer);
        expect(peer.context()).not.toBe(page.context());
        const peerMetadata = peer.locator('#metadata-decoy');
        await peerMetadata.evaluate(row => { (row as HTMLElement).hidden = true; });
        const peerFailure = await refusal(() => requireVisiblePlainGroupMessage(peer, messageText));
        await peerMetadata.evaluate(row => { (row as HTMLElement).hidden = false; });
        const ownerFailure = await refusal(() => copyMessageToEditor(page, messageText));
        console.log('R7_CLIPBOARD_DIRECT_TEXT', id, JSON.stringify({
          peerAccepted: !peerFailure, ownerAccepted: !ownerFailure, peerFailure, ownerFailure,
        }));
        expect({ peerFailure, ownerFailure }).toEqual({ peerFailure: undefined, ownerFailure: undefined });
        expectMessagePaste(events.splice(0), messageText);
        await editor.clear();

        await replaceSelectedMessage(peer, 'Точный текст остался только в метаданных');
        await expectRefusal(() => requireVisiblePlainGroupMessage(peer, messageText), 'Одно видимое сообщение группы с точным текстом');
        await replaceSelectedMessage(peer, messageText);
        await requireVisiblePlainGroupMessage(peer, messageText);
        console.log('R7_CLIPBOARD_METADATA_ONLY_REJECTED', id);

        const selectedPeerMessage = await requireVisiblePlainGroupMessage(peer, messageText);
        const peerId = await selectedPeerMessage.getAttribute('id');
        const peerBody = selectedPeerMessage.getByTestId('message-text');
        await peerBody.evaluate(fragment => {
          const footer = fragment.querySelector(':scope > .dataContainer__c5VV5');
          if (!footer) throw Error('Expected the real default message footer shape.');
          const bold = document.createElement('b');
          bold.textContent = ' продолжение';
          fragment.insertBefore(bold, footer);
        });
        const inlineSuffix = peerBody.locator('b');
        await pwExpect(inlineSuffix).toBeVisible();
        const inlineRefusal = await refusal(() => requireVisiblePlainGroupMessage(peer, messageText));
        console.log('R7_CLIPBOARD_INLINE_SUFFIX', id, JSON.stringify({
          text: await peerBody.innerText(), refused: Boolean(inlineRefusal), peerId,
        }));
        expect(inlineRefusal ?? 'Проверка приняла продолжение сообщения').toContain('Одно видимое сообщение группы с точным текстом');
        await inlineSuffix.evaluate(node => node.remove());
        const restoredPeerMessage = await requireVisiblePlainGroupMessage(peer, messageText);
        expect(await restoredPeerMessage.getAttribute('id')).toBe(peerId);
        console.log('R7_CLIPBOARD_INLINE_SUFFIX_REMOVED', id, peerId);
        await peerBody.evaluate(fragment => {
          const container = fragment.querySelector(':scope > .dataContainer__c5VV5');
          const footer = container?.querySelector(':scope > .footer__tUOnk');
          if (!container || !footer) throw Error('Expected the real default message footer shape.');
          footer.querySelector('[data-testid="message-status-send-time"]')?.removeAttribute('data-testid');
          container.replaceWith(footer);
        });
        const inlineFooterMessage = await requireVisiblePlainGroupMessage(peer, messageText);
        expect(await inlineFooterMessage.getAttribute('id')).toBe(peerId);
        console.log('R7_CLIPBOARD_INLINE_FOOTER', id, peerId);

        await page.locator('#selected-message').evaluate(row => {
          const duplicate = row.cloneNode(true) as HTMLElement;
          duplicate.id = 'duplicate-message';
          row.after(duplicate);
        });
        await expectRefusal(() => copyMessageToEditor(page, messageText), 'Одно видимое сообщение группы с точным текстом');
        await pwExpect(menu).toBeHidden();
        expect(pasteEvents(events, 'chat-keyboard-input')).toEqual([]);
        expect(events.filter(event => event.type === 'click')).toEqual([]);
        console.log('R7_CLIPBOARD_DUPLICATE_REJECTED', id, JSON.stringify(events.splice(0)));

        await page.locator('#duplicate-message').evaluate(row => row.remove());
        await page.locator('#selected-message').evaluate(row => row.parentElement!.append(row));
        await copyMessageToEditor(page, messageText);
        expectMessagePaste(events, messageText);
        console.log('R7_CLIPBOARD_DIRECT_TEXT_RESTORED', id, JSON.stringify(events));
      } finally {
        await peerContext.close();
      }
    });
  }, 60_000);

  clipboardTest(`CLIP-MESSAGE ${id}: refuses nonempty and padded editor text even when visible text normalizes`, async () => {
    await withClipboardBrowser(id, async page => {
      const events = await observeClipboard(page);
      await showMessages(page);
      const editor = page.getByTestId('chat-keyboard-input');
      const copy = page.getByTestId('context-menu').getByTestId('context-menu-item');
      const nbsp = '\u00a0';
      const padded = nbsp + messageText + nbsp;

      await editor.evaluate((node, value) => { node.textContent = value; }, nbsp);
      let callbackInvoked = false;
      const dirtyRefusal = await refusal(() => withGroupMessageClipboard(page, messageText, async () => {
        callbackInvoked = true;
      }));
      const dirtyEvents = events.splice(0);
      console.log('R7_CLIPBOARD_MESSAGE_NONEMPTY', id, JSON.stringify({
        raw: await editor.textContent(), callbackInvoked, events: dirtyEvents, refused: Boolean(dirtyRefusal),
      }));
      expect(await editor.textContent()).toBe(nbsp);
      await editor.clear();

      await copy.evaluate((button, value) => button.setAttribute('data-copy-padding', value), nbsp);
      const paddedRefusal = await refusal(() => copyMessageToEditor(page, messageText));
      const paddedRaw = await editor.textContent();
      console.log('R7_CLIPBOARD_MESSAGE_PADDED', id, JSON.stringify({
        raw: paddedRaw, events, refused: Boolean(paddedRefusal),
      }));
      expect(paddedRaw).toBe(padded);
      await pwExpect(editor).toHaveText(messageText);
      expectMessagePaste(events.splice(0), padded);

      expect({ dirty: dirtyRefusal, padded: paddedRefusal }).toEqual({
        dirty: expect.stringContaining('Редактор группы пуст перед копированием'),
        padded: expect.stringContaining('Точный текст выбранного сообщения после вставки'),
      });
      expect(callbackInvoked).toBe(false);
      expect(dirtyEvents).toEqual([]);

      await editor.clear();
      await copy.evaluate(button => button.removeAttribute('data-copy-padding'));
      await copyMessageToEditor(page, messageText);
      expect(await editor.textContent()).toBe(messageText);
      expectMessagePaste(events, messageText);
      console.log('R7_CLIPBOARD_MESSAGE_UNPADDED', id, JSON.stringify(events));
    });
  }, 60_000);

  clipboardTest(`CLIP-DESCRIPTION ${id}: rejects blocked and wrong-character paste, then shows the exact Cyrillic description and count`, async () => {
    await withClipboardBrowser(id, async page => {
      const events = await observeClipboard(page);
      const form = await showDescription(page);
      const target = 'Описание группы (опционально)';
      const paste = async () => {
        await pwExpect(await pasteGroupDescription(form, descriptionText)).toBeVisible();
      };

      await form.description.evaluate(input => input.addEventListener('paste', event => event.preventDefault(), { once: true }));
      await withCopiedText(page, descriptionText, () => expectRefusal(paste, 'Точное описание группы после вставки'));
      await pwExpect(form.description).toHaveValue('');
      await pwExpect(form.counter).toHaveText('0');
      expectSource(events, descriptionText);
      expectPastes(events, target, [descriptionText], false);
      console.log('R7_CLIPBOARD_DESCRIPTION_BLOCKED', id, JSON.stringify(events.splice(0)));

      const wrongText = 'A'.repeat(220);
      await withCopiedText(page, wrongText, () => expectRefusal(paste, 'Точное описание группы после вставки'));
      await pwExpect(form.description).toHaveValue(wrongText);
      await pwExpect(form.counter).toHaveText('220');
      expectSource(events, wrongText);
      expectPastes(events, target, [wrongText], true);
      console.log('R7_CLIPBOARD_DESCRIPTION_WRONG', id, JSON.stringify(events.splice(0)));
      await form.description.clear();

      await withCopiedText(page, descriptionText, paste);
      expectSource(events, descriptionText);
      expectPastes(events, target, [descriptionText], true);
      console.log('R7_CLIPBOARD_DESCRIPTION_RESTORED', id, JSON.stringify(events.splice(0)));
    });
  }, 60_000);
}
