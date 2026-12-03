import { expect, type Locator, type Page } from '@playwright/test';

type EditorState = {
  value: string;
  start: number;
  end: number;
  direction: HTMLTextAreaElement['selectionDirection'];
};

type LocalEditor = {
  editor: Locator;
  paste(): Promise<string>;
  copyFresh(copy: () => Promise<void>): Promise<(options?: { atEnd?: boolean }) => Promise<string>>;
};

type PasteConfirmation = (check: () => Promise<boolean>, message: string) => Promise<void>;
const confirmPaste: PasteConfirmation = async (check, message) => {
  await expect.poll(check, { message }).toBe(true);
};

// Contracts can control when the polling deadline expires while retaining real keyboard input.
export async function withLocalEditor(page: Page, body: (f: LocalEditor) => Promise<void>,
  confirmation: PasteConfirmation = confirmPaste) {
  const context = page.context();
  const origin = new URL(page.url()).origin;
  const chromium = context.browser()?.browserType().name() === 'chromium';
  if (chromium) await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  const local = await context.newPage();
  try {
    const address = origin + '/test-local-editor-' + crypto.randomUUID();
    await local.route(address, route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><meta charset="utf-8"><label>Локальный редактор<textarea></textarea></label>
        <script>
          const editor = document.querySelector('textarea');
          const blockLatePaste = event => {
            if (event.isTrusted && editor.dataset.pasteBlocked !== undefined) event.preventDefault();
          };
          editor.addEventListener('paste', blockLatePaste);
          editor.addEventListener('beforeinput', event => {
            if (event.inputType === 'insertFromPaste') blockLatePaste(event);
          });
          editor.addEventListener('input', event => {
            if (event.isTrusted && event.inputType === 'insertFromPaste') editor.dataset.pasted = '';
          });
        </script>`,
    }));
    await local.goto(address);
    const editor = local.getByRole('textbox',{name:'Локальный редактор'});
    const snapshot = () => local.evaluate((): EditorState => {
      const field = document.querySelector('textarea')!;
      return { value: field.value, start: field.selectionStart, end: field.selectionEnd, direction: field.selectionDirection };
    });
    let abandonedPaste = false;
    let nextOperation = 0;
    const restore = (state: EditorState, operation?: number) => local.evaluate(({ base, operation, latest, abandon }) => {
      const field = document.querySelector('textarea')!;
      if (operation === undefined) {
        field.dataset.closedPasteOperation = String(latest);
        if (abandon) field.dataset.pasteBlocked = '';
      } else if (operation <= Number(field.dataset.closedPasteOperation ?? '0')) {
        // A reset already queued before cancellation must not touch the restored field.
        return false;
      }
      field.value = base.value;
      field.setSelectionRange(base.start, base.end, base.direction);
      delete field.dataset.pasted;
      return true;
    }, { base: state, operation, latest: nextOperation, abandon: abandonedPaste });
    const pastedValue = () => local.evaluate(() => {
      const field = document.querySelector('textarea')!;
      return field.dataset.pasted === undefined ? null : field.value;
    });

    function requirePasteAvailable() {
      if (abandonedPaste) throw Error('Предыдущая клавиатурная вставка в локальном редакторе не завершилась');
    }

    async function receivePaste(base: EditorState, accepts: (value: string) => boolean, message: string, retry = false) {
      const operation = ++nextOperation;
      const attempt: { state: 'ready' | 'pending' | 'observed' } = { state: 'ready' };
      let closed = false;
      let result = '';
      try {
        await confirmation(async () => {
          if (closed) return false;
          if (attempt.state === 'ready') {
            const restored = await restore(base, operation);
            if (closed || !restored) return false;
            attempt.state = 'pending';
            await local.keyboard.press('ControlOrMeta+v');
          }
          if (closed) return false;
          const value = await pastedValue();
          if (closed || value === null) return false;
          attempt.state = 'observed';
          if (!accepts(value)) {
            if (retry) attempt.state = 'ready';
            return false;
          }
          result = value;
          return true;
        }, message);
        return result;
      } finally {
        // The polling deadline may expire with a keyboard command still in flight.
        // In that case the caller restores and permanently disarms this editor.
        closed = true;
        if (attempt.state === 'pending') abandonedPaste = true;
      }
    }

    await expect(editor).toHaveValue('');
    await page.bringToFront();
    await body({editor, async paste() {
      const before = await editor.inputValue();
      if (chromium) {
        await page.bringToFront();
        await expect.poll(() => page.evaluate(async () => Boolean(await navigator.clipboard.readText()))).toBe(true);
      }
      await local.bringToFront();
      await editor.focus();
      await editor.press('ControlOrMeta+v');
      await expect.poll(() => editor.inputValue().then(text => text !== before)).toBe(true);
      return editor.inputValue();
    }, async copyFresh(copy) {
      requirePasteAvailable();
      const sentinel = 'TEST_Буфер_' + crypto.randomUUID();
      await local.bringToFront();
      const before = await snapshot();
      try {
        await editor.fill(sentinel);
        await local.keyboard.press('ControlOrMeta+a');
        await local.keyboard.press('ControlOrMeta+c');
        await receivePaste({ value: '', start: 0, end: 0, direction: 'none' }, value => value === sentinel,
          'Проверочная строка действительно попала в буфер');
      } finally {
        await restore(before);
      }
      await page.bringToFront();
      await copy();

      return async ({ atEnd = false } = {}) => {
        requirePasteAvailable();
        await local.bringToFront();
        await local.evaluate(() => { document.querySelector('textarea')!.focus(); });
        if (atEnd) await local.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
        const base = await snapshot();
        const prefix = base.value.slice(0, base.start);
        const suffix = base.value.slice(base.end);
        try {
          return await receivePaste(base, value => {
            if (!value.startsWith(prefix) || !value.endsWith(suffix)) return false;
            const inserted = value.slice(prefix.length, value.length - suffix.length);
            return inserted.length > 0 && !inserted.includes(sentinel);
          }, 'После команды «Копировать» получен свежий текст из буфера', true);
        } catch (error) {
          await restore(base);
          throw error;
        }
      };
    }});
  } finally { await local.close(); }
}

export async function copyInvitationAddress(page: Page, expected: string, copy: () => Promise<void>) {
  let address = '';
  await withLocalEditor(page, async sink => {
    const sentinel = 'TEST_Буфер_' + crypto.randomUUID();
    await sink.editor.fill(sentinel);
    await sink.editor.press('ControlOrMeta+a');
    await sink.editor.press('ControlOrMeta+c');
    await sink.editor.clear();
    expect(await sink.paste() === sentinel, 'Проверочная строка действительно попала в буфер').toBe(true);
    await sink.editor.clear();
    await page.bringToFront();
    await copy();
    await expect.poll(async () => {
      await sink.editor.clear();
      address = await sink.paste();
      return address === expected;
    }, { message: 'В буфере полная ссылка, отображённая в информации о группе' }).toBe(true);
  });
  return address;
}

export function renderedConditions(modal: Locator) {
  return {
    phone: modal.getByText(/Позвоните на единый номер.*наберите добавочный номер/is),
    expiry: modal.getByText(/Доступ по ссылке (?:не ограничен|будет предоставлен до|до|действует до)/i),
  };
}
