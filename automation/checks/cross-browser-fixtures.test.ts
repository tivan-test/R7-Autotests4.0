import { expect, spyOn, test } from 'bun:test';
import { chromium, firefox, webkit, expect as pwExpect, type Browser, type Locator } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../runner/browsers';
import { copyInvitationAddress, withLocalEditor } from '../../tests/web-pc/fixtures/group-invitations/native-clipboard-editor';
import { originalAvatar } from '../../tests/web-pc/fixtures/group-details/wizard-media';

const engines = { chromium, firefox, webkit };
const groupUrl = 'https://clipboard.invalid/group';
const address = 'https://clipboard.invalid/join/current';

for (const id of coreBrowserIds) {
  test(`CLIP-INVITE ${id}: an absent copy control leaves a stale paste, then the restored control copies the current link`, async () => {
    const profile = browserProfile(id, {});
    const browser = await engines[profile.engine].launch({ channel: profile.channel });
    try {
      const context = await browser.newContext();
      try {
        const pasted: string[] = [];
        await context.exposeBinding('recordClipboardPaste', (_source, value: string) => {
          pasted.push(value);
        });
        await context.addInitScript(() => {
          const recordClipboardPaste = (window as unknown as {
            recordClipboardPaste(value: string): Promise<void>;
          }).recordClipboardPaste;
          document.addEventListener('input', event => {
            if (event instanceof InputEvent && event.isTrusted && event.inputType === 'insertFromPaste' &&
                event.target instanceof HTMLTextAreaElement) {
              void recordClipboardPaste(event.target.value);
            }
          });
        });
        await context.route('**/*', route => route.request().url() === groupUrl ?
          route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: `<!doctype html><meta charset="utf-8"><output data-testid="invitation-address">${address}</output>
              <button onclick="navigator.clipboard.writeText(document.querySelector('output').textContent)">Копировать ссылку</button>
              <template id="removed-control"></template>`,
          }) : route.abort());

        const page = await context.newPage();
        await page.goto(groupUrl);
        const displayed = await page.getByTestId('invitation-address').innerText();
        expect(displayed).toBe(address);
        const copy = page.getByRole('button', { name: 'Копировать ссылку' });
        expect(await copy.count()).toBe(1);
        const performCopy = async () => {
          if (await copy.isVisible()) await copy.click();
        };

        await copy.evaluate(button => document.querySelector('template')!.content.append(button));
        expect(await copy.count()).toBe(0);

        let failure: Error | undefined;
        try {
          await copyInvitationAddress(page, displayed, performCopy);
        } catch (error) {
          if (!(error instanceof Error)) throw error;
          failure = error;
        }
        expect(failure?.message).toContain('В буфере полная ссылка');
        const [sentinel, ...stale] = pasted.splice(0);
        expect(sentinel).toMatch(/^TEST_Буфер_/u);
        expect(stale.length).toBeGreaterThan(0);
        expect(stale.every(value => value === sentinel)).toBe(true);

        await page.locator('template').evaluate(template => template.after((template as HTMLTemplateElement).content));
        expect(await copy.count()).toBe(1);
        expect(await copyInvitationAddress(page, displayed, performCopy)).toBe(address);
        expect(pasted.at(-1)).toBe(address);

        await withLocalEditor(page, async sink => {
          await sink.editor.fill(displayed + '\n');
          await page.bringToFront();
          await copy.click();
          await sink.editor.press('ControlOrMeta+End');
          expect(await sink.paste()).toBe(address + '\n' + address);
        });
      } finally {
        await context.close();
      }
    } finally {
      await browser.close();
    }
  }, 60_000);
}

type TextareaSelection = [number, number, HTMLTextAreaElement['selectionDirection']];
type ClipboardObservation = {
  type: 'copy' | 'paste' | 'input';
  text: string;
  before?: string;
  selection?: TextareaSelection;
};
type ObservedTextarea = HTMLTextAreaElement & { clipboardEvents: ClipboardObservation[] };

async function observeEditorClipboard(editor: Locator) {
  const local = editor.page();
  await local.evaluate(() => {
    const field = document.querySelector<ObservedTextarea>('textarea')!;
    field.clipboardEvents = [];
    field.addEventListener('copy', event => {
      if (event.isTrusted) {
        field.clipboardEvents.push({ type: 'copy', text: field.value.slice(field.selectionStart, field.selectionEnd) });
      }
    });
    field.addEventListener('paste', event => {
      if (event.isTrusted) {
        field.clipboardEvents.push({
          type: 'paste',
          text: event.clipboardData?.getData('text/plain').replace(/\r\n/g, '\n') ?? '',
          before: field.value,
          selection: [field.selectionStart, field.selectionEnd, field.selectionDirection],
        });
      }
    });
    field.addEventListener('input', event => {
      if (event.isTrusted && event instanceof InputEvent && event.inputType === 'insertFromPaste') {
        field.clipboardEvents.push({ type: 'input', text: field.value });
      }
    });
  });
  return () => local.evaluate(() => document.querySelector<ObservedTextarea>('textarea')!.clipboardEvents.splice(0));
}

function expectConfirmedCopy(events: ClipboardObservation[], text: string) {
  expect(events).toEqual([
    { type: 'copy', text },
    expect.objectContaining({ type: 'paste', text, before: '' }),
    { type: 'input', text },
  ]);
}

async function holdPasteConfirmation(editor: Locator) {
  const local = editor.page();
  await local.evaluate(() => {
    const field = document.querySelector('textarea')!;
    // Hide only the fixture's observation. The browser still performs the trusted paste and input.
    const flags = new Proxy(field.dataset, {
      get(target, key) {
        if (key === 'pasted' && target.pasted !== undefined && !target.confirmationReleased) {
          target.withheldReads = String(Number(target.withheldReads ?? '0') + 1);
          return undefined;
        }
        return Reflect.get(target, key, target);
      },
    });
    Object.defineProperty(field, 'dataset', { value: flags });
  });
  return {
    reads: () => local.evaluate(() => Number(document.querySelector('textarea')!.dataset.withheldReads ?? '0')),
    release: () => local.evaluate(() => { document.querySelector('textarea')!.dataset.confirmationReleased = 'true'; }),
  };
}

async function delayedPasteSource(browser: Browser) {
  const context = await browser.newContext();
  await context.route('**/*', route => route.request().url() === groupUrl ?
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><meta charset="utf-8"><output>${address}</output>
        <button onclick="navigator.clipboard.writeText(document.querySelector('output').textContent)
          .then(() => this.dataset.written = 'true')">Копировать</button>`,
    }) : route.abort());
  const page = await context.newPage();
  await page.goto(groupUrl);
  const copy = page.getByRole('button', { name: 'Копировать', exact: true });
  const performCopy = async () => {
    await copy.click();
    await pwExpect(copy).toHaveAttribute('data-written', 'true');
  };
  return { page, copy, performCopy };
}

for (const id of ['chromium', 'firefox', 'webkit'] as const) {
  test.serial(`CLIP-INVITE fresh ${id}: rejects an inactive Copy with an exact stale address, then pastes a new copy`, async () => {
    const browser = await engines[id].launch();
    try {
      const context = await browser.newContext();
      try {
        await context.route('**/*', route => route.request().url() === groupUrl ?
          route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: `<!doctype html><meta charset="utf-8"><output>${address}</output>
              <button data-clicks="0">Копировать</button>
              <script>
                const button = document.querySelector('button');
                button.addEventListener('click', event => {
                  if (!event.isTrusted) return;
                  const clicks = String(Number(button.dataset.clicks) + 1);
                  button.dataset.clicks = clicks;
                  if (button.dataset.enabled === 'true') {
                    void navigator.clipboard.writeText(document.querySelector('output').textContent)
                      .then(() => { button.dataset.written = clicks; });
                  }
                });
              </script>`,
          }) : route.abort());
        const page = await context.newPage();
        await page.goto(groupUrl);
        const output = page.locator('output');
        const displayed = await output.textContent();
        expect(displayed).toBe(address);
        const copy = page.getByRole('button', { name: 'Копировать', exact: true });
        const sentinels = new Set<string>();

        async function clickAfterSeed(takeEvents: () => Promise<ClipboardObservation[]>, written?: string) {
          const seed = await takeEvents();
          const sentinel = seed[0]?.text ?? '';
          expect(sentinel).toMatch(/^TEST_Буфер_[0-9a-f-]{36}$/u);
          expectConfirmedCopy(seed, sentinel);
          expect(sentinels.has(sentinel)).toBe(false);
          sentinels.add(sentinel);
          expect(await page.evaluate(() => document.hasFocus())).toBe(true);
          await copy.click();
          if (written) await pwExpect(copy).toHaveAttribute('data-written', written);
          return sentinel;
        }

        await withLocalEditor(page, async sink => {
          const field = sink.editor;
          const takeEvents = await observeEditorClipboard(field);
          await field.page().bringToFront();
          await field.fill(address);
          await field.press('ControlOrMeta+a');
          await field.press('ControlOrMeta+c');
          await field.clear();
          await field.press('ControlOrMeta+v');
          await pwExpect(field).toHaveValue(address);
          expectConfirmedCopy(await takeEvents(), address);

          const base = 'Первая строка\nвыбор\nПоследняя строка';
          const start = 'Первая строка\n'.length;
          const end = start + 'выбор'.length;
          await field.fill(base);
          await field.evaluate((node: HTMLTextAreaElement, range) => {
            node.setSelectionRange(range.start, range.end, 'backward');
          }, { start, end });
          const readSelection = () => field.evaluate((node: HTMLTextAreaElement): TextareaSelection =>
            [node.selectionStart, node.selectionEnd, node.selectionDirection]);
          const selection: TextareaSelection = [start, end, 'backward'];

          let staleSentinel = '';
          const stalePaste = await sink.copyFresh(async () => {
            expect(await field.inputValue()).toBe(base);
            expect(await readSelection()).toEqual(selection);
            staleSentinel = await clickAfterSeed(takeEvents);
          });
          await expect(stalePaste()).rejects.toThrow('После команды «Копировать» получен свежий текст из буфера');
          expect(await copy.getAttribute('data-clicks')).toBe('1');
          expect(await field.inputValue()).toBe(base);
          expect(await readSelection()).toEqual(selection);
          const staleEvents = await takeEvents();
          const completed = staleEvents.filter(event => event.type === 'input');
          expect(completed.length).toBeGreaterThan(0);
          const staleAttempt: ClipboardObservation = { type: 'paste', text: staleSentinel, before: base, selection };
          const staleResult = base.slice(0, start) + staleSentinel + base.slice(end);
          const expected = completed.flatMap<ClipboardObservation>(() => [
            staleAttempt,
            { type: 'input', text: staleResult },
          ]);
          expect(staleEvents.slice(0, expected.length)).toEqual(expected);
          const unfinished = staleEvents.slice(expected.length);
          if (unfinished.length) expect(unfinished).toEqual([staleAttempt]);
        });

        await copy.evaluate(button => button.setAttribute('data-enabled', 'true'));
        await withLocalEditor(page, async sink => {
          const field = sink.editor;
          const takeEvents = await observeEditorClipboard(field);
          const firstLine = address + '\n';
          await field.fill(firstLine);
          await field.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(0, 0));
          const addressPaste = await sink.copyFresh(async () => { await clickAfterSeed(takeEvents, '2'); });
          expect(await addressPaste({ atEnd: true })).toBe(firstLine + address);
          expect(await field.inputValue()).toBe(firstLine + address);
          expect((await takeEvents()).filter(event => event.type === 'paste')).toEqual(
            expect.arrayContaining([expect.objectContaining({ text: address, before: firstLine })]),
          );
          expect(await copy.getAttribute('data-clicks')).toBe('2');

          const invitation = `П1 приглашает в группу\n\n${address}\nДобавочный номер *12345*`;
          await output.evaluate((node, value) => { node.textContent = value; }, invitation);
          await field.clear();
          const invitationPaste = await sink.copyFresh(async () => { await clickAfterSeed(takeEvents, '3'); });
          expect(await invitationPaste()).toBe(invitation);
          expect(await field.inputValue()).toBe(invitation);
          expect((await takeEvents()).at(-1)).toEqual({ type: 'input', text: invitation });
          expect(await copy.getAttribute('data-clicks')).toBe('3');
        });
      } finally {
        await context.close();
      }
    } finally {
      await browser.close();
    }
  }, 60_000);

  test.serial(`CLIP-INVITE delayed ${id}: observes one trusted insertion until its confirmation is released`, async () => {
    const browser = await engines[id].launch();
    try {
      const { page, performCopy } = await delayedPasteSource(browser);
      await withLocalEditor(page, async sink => {
        const paste = await sink.copyFresh(performCopy);
        const takeEvents = await observeEditorClipboard(sink.editor);
        const confirmation = await holdPasteConfirmation(sink.editor);
        const outcome = paste().then(value => ({ value }), error => ({ error }));
        let beforeRelease: ClipboardObservation[];
        try {
          await pwExpect.poll(confirmation.reads).toBeGreaterThan(1);
          beforeRelease = await takeEvents();
        } finally {
          await confirmation.release();
        }
        expect(await outcome).toEqual({ value: address });
        expect(beforeRelease).toEqual([
          expect.objectContaining({ type: 'paste', text: address, before: '' }),
          { type: 'input', text: address },
        ]);
        expect(await takeEvents()).toEqual([]);
      });
    } finally {
      await browser.close();
    }
  }, 60_000);

  test.serial(`CLIP-INVITE delayed ${id}: a timed-out confirmation restores and retires the editor`, async () => {
    const browser = await engines[id].launch();
    try {
      const { page, copy, performCopy } = await delayedPasteSource(browser);
      const base = 'Первая строка\nвыбор\nПоследняя строка';
      const start = 'Первая строка\n'.length;
      const end = start + 'выбор'.length;
      const selection: TextareaSelection = [start, end, 'backward'];
      const restored = { value: base, selection };
      for (const stage of ['result', 'sentinel'] as const) {
        let expireConfirmation = false;
        let expiredConfirmations = 0;
        await withLocalEditor(page, async sink => {
          const field = sink.editor;
          const local = field.page();
          await field.fill(base);
          await local.evaluate(range => {
            document.querySelector('textarea')!.setSelectionRange(range[0], range[1], range[2]);
          }, selection);
          const readState = () => local.evaluate(() => {
            const node = document.querySelector('textarea')!;
            return { value: node.value, selection: [node.selectionStart, node.selectionEnd, node.selectionDirection] };
          });
          const paste = stage === 'result' ? await sink.copyFresh(performCopy) : undefined;
          if (stage === 'sentinel') {
            await copy.evaluate(button => button.removeAttribute('data-written'));
          }
          const takeEvents = await observeEditorClipboard(field);
          const confirmation = await holdPasteConfirmation(field);
          expireConfirmation = true;
          if (paste) {
            await expect(paste()).rejects.toThrow('После команды «Копировать» получен свежий текст из буфера');
            expect(await takeEvents()).toEqual([
              { type: 'paste', text: address, before: base, selection },
              { type: 'input', text: base.slice(0, start) + address + base.slice(end) },
            ]);
          } else {
            await expect(sink.copyFresh(performCopy)).rejects.toThrow('Проверочная строка действительно попала в буфер');
            const events = await takeEvents();
            const sentinel = events[0]?.text ?? '';
            expect(sentinel).toMatch(/^TEST_Буфер_/u);
            expectConfirmedCopy(events, sentinel);
            expect(await copy.getAttribute('data-written')).toBeNull();
          }
          expect(await confirmation.reads()).toBeGreaterThan(0);
          expect(await readState()).toEqual(restored);
          await confirmation.release();
          await local.evaluate(() => { document.querySelector('textarea')!.focus(); });
          await local.keyboard.press('ControlOrMeta+v');
          const late = await takeEvents();
          expect(late).toEqual([expect.objectContaining({ type: 'paste', before: base, selection })]);
          expect(await readState()).toEqual(restored);
          await expect(sink.copyFresh(performCopy)).rejects.toThrow('Предыдущая клавиатурная вставка');
          expect(await takeEvents()).toEqual([]);
          if (paste) await expect(paste()).rejects.toThrow('Предыдущая клавиатурная вставка');
        }, async (check, message) => {
          if (!expireConfirmation) {
            await pwExpect.poll(check, { message }).toBe(true);
            return;
          }
          // Expire only after the actual keyboard command and one withheld observation.
          // A loaded engine can otherwise time out before it reaches that observation.
          expect(await check()).toBe(false);
          expiredConfirmations++;
          throw Error(message);
        });
        expect(expiredConfirmations).toBe(1);
      }
    } finally {
      await browser.close();
    }
  }, 60_000);

  for (const stage of ['result', 'sentinel'] as const) {
    for (const timing of ['acknowledgment', 'dispatch'] as const) {
      test.serial(`CLIP-INVITE delayed ${id}: expiry during ${stage} keyboard ${timing} blocks late changes`, async () => {
        const browser = await engines[id].launch();
        try {
          const { page, copy, performCopy } = await delayedPasteSource(browser);
        let armed = false;
        let reach!: () => void;
        let release!: () => void;
        const reached = new Promise<void>(resolve => { reach = resolve; });
        const released = new Promise<void>(resolve => { release = resolve; });
        let parked: Promise<boolean> | undefined;
        let commands = 0;
        const base = 'Первая строка\nвыбор\nПоследняя строка';
        const start = 'Первая строка\n'.length;
        const selection: TextareaSelection = [start, start + 'выбор'.length, 'backward'];
        await withLocalEditor(page, async sink => {
          const local = sink.editor.page();
          await sink.editor.fill(base);
          await local.evaluate(range => {
            document.querySelector('textarea')!.setSelectionRange(...range);
          }, selection);
          const state = () => local.evaluate(() => {
            const field = document.querySelector('textarea')!;
            return { value: field.value, selection: [field.selectionStart, field.selectionEnd, field.selectionDirection] };
          });
          const before = await state();
          const paste = stage === 'result' ? await sink.copyFresh(performCopy) : undefined;
          if (!paste) await copy.evaluate(button => button.removeAttribute('data-written'));
          const takeEvents = await observeEditorClipboard(sink.editor);
          const confirmation = await holdPasteConfirmation(sink.editor);
          const realPress = local.keyboard.press.bind(local.keyboard);
          const press = spyOn(local.keyboard, 'press').mockImplementation(async (key, options) => {
            if (!armed || key !== 'ControlOrMeta+v') return realPress(key, options);
            commands++;
            if (timing === 'acknowledgment') await realPress(key, options);
            reach();
            await released;
            if (timing === 'dispatch') await realPress(key, options);
          });
          try {
            armed = true;
            await expect(paste ? paste() : sink.copyFresh(performCopy)).rejects.toThrow(
              paste ? 'После команды «Копировать» получен свежий текст из буфера' : 'Проверочная строка действительно попала в буфер');
            expect(commands).toBe(1);
            expect(await state()).toEqual(before);
            expect(await confirmation.reads()).toBe(0);
            const early = await takeEvents();
            const text = paste ? address : early[0]?.text ?? '';
            if (!paste) {
              expect(text).toMatch(/^TEST_Буфер_/u);
              expect(await copy.getAttribute('data-written')).toBeNull();
            }
            if (timing === 'acknowledgment') {
              if (!paste) expectConfirmedCopy(early, text);
              else expect(early).toEqual([
                { type: 'paste', text, before: base, selection },
                { type: 'input', text: base.slice(0, selection[0]) + text + base.slice(selection[1]) },
              ]);
            } else {
              expect(early).toEqual(paste ? [] : [{ type: 'copy', text }]);
            }
            release();
            expect(await parked).toBe(false);
            expect(await takeEvents()).toEqual(timing === 'acknowledgment' ? [] : [
              { type: 'paste', text, before: base, selection },
            ]);
            expect(await state()).toEqual(before);
            await expect(sink.copyFresh(performCopy)).rejects.toThrow('Предыдущая клавиатурная вставка');
            if (paste) await expect(paste()).rejects.toThrow('Предыдущая клавиатурная вставка');
            expect(await takeEvents()).toEqual([]);
          } finally {
            release();
            try { await parked; } finally { press.mockRestore(); }
          }
        }, async (check, message) => {
          if (!armed) return pwExpect.poll(check, { message }).toBe(true);
          parked = check();
          void parked.catch(() => {});
            await Promise.race([reached, parked.then(() => {
              throw Error('Проверка вставки завершилась до клавиатурного барьера');
            })]);
          throw Error(message);
        });
        } finally { await browser.close(); }
      }, 60_000);
    }
  }
}

for (const id of coreBrowserIds) {
  test(`NATIVE-AVATAR-FILTER ${id}: installing the text avatar rejects the original-camera check`, async () => {
    const profile = browserProfile(id, {});
    const browser = await engines[profile.engine].launch({ channel: profile.channel });
    try {
      const page = await browser.newPage();
      await page.setContent(`<form><input aria-label="Group name"><label class="group-settings__avatar">
        <svg width="32" height="32" aria-label="Camera"><circle cx="16" cy="16" r="8"/></svg>
        <span class="js-group-image">z-probe.txt</span></label></form>`);
      const form = page.locator('form');
      const name = page.getByRole('textbox', { name: 'Group name' });
      expect(await name.isEditable()).toBe(true);
      await expect(originalAvatar(form)).rejects.toThrow();
      await page.getByText('z-probe.txt').evaluate(node => { node.setAttribute('hidden', ''); });
      await originalAvatar(form);
      expect(await name.isEditable()).toBe(true);
    } finally { await browser.close(); }
  }, 30_000);
}
