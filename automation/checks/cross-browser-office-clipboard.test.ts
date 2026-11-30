import { expect, test } from 'bun:test';
import { chromium, firefox, webkit, expect as pwExpect, type Browser, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../runner/browsers';
import { copyParagraphsFromWord, paragraphsFromClipboard, wordEditor } from '../../tests/web-pc/fixtures/chat-events/word-editor';
import { openCard } from '../../tests/web-pc/fixtures/collaborative-documents/office-card';
import { workspace } from '../../tests/web-pc/fixtures/collaborative-documents/revisions/90f2cfeac29c0885/office-workspace';
import { selectedSlideText, slidePosition } from '../../tests/web-pc/fixtures/shared-files/revisions/49c8294f839c3253/diagram-editor';

const officeClipboardTest = process.env.R7_TEST_OFFICE_CLIPBOARD === '1' ? test.serial : test.skip;
const engines = { chromium, firefox, webkit };
const chatUrl = 'https://office-chat.invalid/chat';
const officeUrl = 'https://office-shell.invalid/editor';
const wrapperUrl = 'https://office-shell.invalid/presentation';
const officeOrigin = 'https://office-editor.invalid';
const slideTitle = 'TEST_Слайд';

type ClipboardRecord = {
  type: string;
  target: string;
  trusted: boolean;
  text?: string;
  before?: string;
  url: string;
};

async function withBrowser(id: typeof coreBrowserIds[number], body: (browser: Browser) => Promise<void>) {
  if (process.platform !== 'linux') throw Error('Run the Office clipboard contract in an isolated Linux Playwright runtime.');
  const profile = browserProfile(id, {});
  const browser = await engines[profile.engine].launch({ channel: profile.channel });
  try {
    console.log('R7_OFFICE_CLIPBOARD_BROWSER', JSON.stringify({ ...profile, version: browser.version() }));
    await body(browser);
  } finally {
    await browser.close();
  }
}

async function observeClipboard(context: BrowserContext) {
  const events: ClipboardRecord[] = [];
  await context.exposeBinding('observeOfficeClipboard', (_source, event: ClipboardRecord) => {
    events.push(event);
  });
  await context.addInitScript(() => {
    const observe = (window as unknown as { observeOfficeClipboard(event: ClipboardRecord): Promise<void> }).observeOfficeClipboard;
    function record(event: ClipboardEvent) {
      const target = event.target instanceof HTMLTextAreaElement ? event.target : document.activeElement;
      if (!(target instanceof HTMLTextAreaElement) || !target.id) return;
      void observe({
        type: event.type,
        target: target.id,
        trusted: event.isTrusted,
        text: event.type === 'paste' ? event.clipboardData?.getData('text/plain') : undefined,
        before: event.type === 'paste' ? target.value : undefined,
        url: location.href,
      });
    }
    document.addEventListener('copy', record, true);
    document.addEventListener('paste', record, true);
  });
  return events;
}

function editorHtml(filename: string, kind: 'word' | 'slides') {
  const script = `
    const controls = document.querySelectorAll('textarea');
    for (const control of controls) {
      control.addEventListener('copy', event => {
        if (control.dataset.copyDisabled === 'true') event.preventDefault();
      });
    }
    if (document.querySelector('#slide-title')) {
      const titleShape = {
        getPlaceholderType: () => 15,
        getDocContent: () => ({ Content: [{ GetText: () => document.body.dataset.sdkTitle }] }),
      };
      const bodyShape = {
        getPlaceholderType: () => 16,
        getDocContent: () => ({ Content: [{ GetText: () => document.querySelector('#slide-body').value }] }),
      };
      window.AscFormat = { phType_title: 14, phType_ctrTitle: 15 };
      window.Asc = { editor: { WordControl: { m_oLogicDocument: {
        GetCurrentSlide: () => ({ cSld: { spTree: [bodyShape, titleShape] } }),
      } } } };
    }
  `;
  const controls = kind === 'word' ?
    '<div id="id_main_view"><textarea id="word-copy" aria-label="Документ"></textarea></div>' :
    '<textarea id="slide-title" aria-label="Заголовок"></textarea><textarea id="slide-body" aria-label="Текст слайда"></textarea><div id="status-label-pages">Слайд 3 из 3</div>';
  return `<title>${filename}</title><style>
    canvas { display: block; width: 160px; height: 80px }
    #id_main_view { width: 320px; height: 128px }
    textarea { display: block; width: 100%; height: 100%; box-sizing: border-box }
  </style><input id="title-doc-name" value="${filename}"><canvas id="id_viewer"></canvas>${controls}<script>${script}</script>`;
}

async function withOffice(
  browser: Browser,
  filename: string,
  kind: 'word' | 'slides',
  edit: boolean,
  body: (editor: Page, events: ClipboardRecord[], sourceUrl: string) => Promise<void>,
) {
  const context = await browser.newContext();
  try {
    const events = await observeClipboard(context);
    const sourceUrl = officeOrigin + (kind === 'word' ? '/apps/documenteditor/main/index.html' : '/apps/presentationeditor/main/index.html');
    const decoyUrl = sourceUrl + '?decoy';
    const frames = `<iframe title="Похожий файл" src="${decoyUrl}"></iframe><iframe title="Рабочий файл" src="${sourceUrl}"></iframe>`;
    const documents = new Map([
      [chatUrl, `<article class="r7DocumentFragment__QFvcN"><span>${filename}</span><a href="${officeUrl}" target="_blank">Открыть</a></article>`],
      [officeUrl, kind === 'word' ? frames : `<iframe title="Общий редактор" src="${wrapperUrl}"></iframe>`],
      [wrapperUrl, frames],
      [sourceUrl, editorHtml(filename, kind)],
      [decoyUrl, editorHtml(filename + ' — другая копия', kind)],
    ]);
    for (const [url, html] of documents) {
      await context.route(url, route => route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8">' + html,
      }));
    }
    const page = await context.newPage();
    await page.goto(chatUrl);
    const opened = await openCard(page, page.locator('body'), filename, edit);
    try {
      await opened.choose();
      const editor = opened.editor();
      await pwExpect.poll(() => editor.frames().some(frame => frame.url() === sourceUrl)).toBe(true);
      await body(editor, events, sourceUrl);
      expect(context.pages()).toHaveLength(2);
    } finally {
      await opened.close();
    }
    expect(context.pages()).toEqual([page]);
  } finally {
    await context.close();
  }
}

async function refusal(body: () => Promise<unknown>, expected: string) {
  const error = await body().then(() => undefined, (error: unknown) => error);
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).toContain(expected);
}

async function changeWordTitle(frame: Frame, filename: string) {
  await frame.evaluate(name => {
    document.title = name;
    (document.querySelector('#title-doc-name') as HTMLInputElement).value = name;
  }, filename);
}

async function setCopyControl(frame: Frame, id: string, text: string, disabled = false) {
  const control = frame.locator('#' + id);
  await control.evaluate((element, data) => {
    const area = element as HTMLTextAreaElement;
    area.value = data.text;
    area.dataset.copyDisabled = String(data.disabled);
  }, { text, disabled });
  return control;
}

async function observeRead<T>(
  events: ClipboardRecord[],
  label: string,
  sourceUrl: string,
  target: string,
  expected: string | undefined,
  body: () => Promise<T>,
): Promise<T> {
  const start = events.length;
  try {
    const result = await body();
    const read = () => events.slice(start);
    await pwExpect.poll(() => read().filter(event => event.type === 'paste').length, { timeout: 2000 }).toBeGreaterThanOrEqual(2);
    const observed = read();
    const sourceCopy = observed.filter(event => event.type === 'copy' && event.url.startsWith(officeOrigin));
    expect(sourceCopy).toHaveLength(1);
    expect(sourceCopy[0]).toMatchObject({ type: 'copy', target, trusted: true, url: sourceUrl });
    const paste = observed.filter(event => event.type === 'paste');
    expect(paste).toHaveLength(2);
    expect(paste.every(event => event.trusted && event.before === '' && event.target === 'clipboard-source' &&
      event.url.startsWith('https://r7-clipboard-source.invalid/'))).toBe(true);
    expect(paste[0].text).toMatch(/^TEST_Контроль_[\da-f-]{36}$/i);
    expect(observed.indexOf(paste[0])).toBeLessThan(observed.indexOf(sourceCopy[0]));
    expect(observed.indexOf(sourceCopy[0])).toBeLessThan(observed.indexOf(paste[1]));
    expect(paste[1].text).toBe(expected ?? paste[0].text);
    return result;
  } finally {
    console.log('R7_OFFICE_CLIPBOARD_EVENTS', JSON.stringify({ label, events: events.slice(start) }));
  }
}

for (const id of coreBrowserIds) {
  officeClipboardTest(`OFFICE-WORD-VIEW ${id}: RG-0241 exact document and visible canvas`, async () => {
    await withBrowser(id, browser => withOffice(browser, 'TEST_Просмотр.docx', 'word', false, async (editor, _events, sourceUrl) => {
      const view = await wordEditor(editor, 'TEST_Просмотр.docx');
      expect(view.frame.url()).toBe(sourceUrl);
      await changeWordTitle(view.frame, 'TEST_Просмотр.docx — другая копия');
      const attachments: { name: string; contentType?: string; body?: Buffer | string }[] = [];
      const info = { async attach(name: string, options: { contentType?: string; body?: Buffer | string }) {
        attachments.push({ name, ...options });
      } };
      await refusal(() => wordEditor(editor, 'TEST_Просмотр.docx', info), 'видны рабочая область и точное имя файла');
      expect(attachments).toHaveLength(1);
      expect(attachments[0].name).toBe('editor-before-close');
      expect(attachments[0].contentType).toBe('image/png');
      expect((attachments[0].body as Buffer).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

      await changeWordTitle(view.frame, 'TEST_Просмотр.docx');
      const restored = await wordEditor(editor, 'TEST_Просмотр.docx');
      expect(restored.frame.url()).toBe(sourceUrl);
      await pwExpect(restored.canvas).toBeVisible();
      const box = await restored.canvas.boundingBox();
      expect((box?.width ?? 0) * (box?.height ?? 0)).toBeGreaterThan(0);
    }));
  }, 60_000);

  officeClipboardTest(`OFFICE-WORD-VIEW ${id}: RG-0242 native copy contains the exact paragraph`, async () => {
    await withBrowser(id, browser => withOffice(browser, 'TEST_Абзац.docx', 'word', false, async (editor, events, sourceUrl) => {
      const { frame } = await wordEditor(editor, 'TEST_Абзац.docx');
      expect(frame.url()).toBe(sourceUrl);
      const paragraph = 'TEST_Абзац_' + crypto.randomUUID();
      const getParagraphs = () => copyParagraphsFromWord(editor, 'TEST_Абзац.docx');
      const probe = <T>(label: string, expected: string | undefined, body: () => Promise<T>) =>
        observeRead(events, label, sourceUrl, 'word-copy', expected, body);
      const initial = ['Начало', paragraph, 'Конец'];
      await setCopyControl(frame, 'word-copy', initial.join('\n'));
      expect(await probe('первое копирование Word', initial.join('\n'), getParagraphs)).toEqual(initial);

      await setCopyControl(frame, 'word-copy', initial.join('\n'), true);
      await probe('Word copy отключён', undefined, () => refusal(getParagraphs, 'новый текст из буфера'));

      const substring = ['Заменённое начало', 'Только подстрока ' + paragraph + ' в строке', 'Заменённый конец'];
      await setCopyControl(frame, 'word-copy', substring.join('\n'));
      const wrong = await probe('Word скопирована подстрока', substring.join('\n'), getParagraphs);
      expect(wrong).toEqual(substring);
      expect(wrong).not.toContain(paragraph);

      const restored = ['Новый первый абзац', paragraph, 'Новый последний абзац'];
      await setCopyControl(frame, 'word-copy', restored.join('\n'));
      const actual = await probe('Word copy восстановлен', restored.join('\n'), getParagraphs);
      expect(actual).toEqual(restored);
      expect(actual).toContain(paragraph);
      expect(paragraphsFromClipboard('Первый\r\nВторой\rТретий\nЧетвёртый')).toEqual(['Первый', 'Второй', 'Третий', 'Четвёртый']);
    }));
  }, 60_000);

  officeClipboardTest(`OFFICE-SLIDE ${id}: RG-0292 native copy matches the current slide title for two roles`, async () => {
    await withBrowser(id, async browser => {
      const filename = 'TEST_Заголовок.pptx';
      const prefixed = '  ' + slideTitle + '  ';
      const sentinels: string[] = [];
      for (const edit of [true, false]) {
        await withOffice(browser, filename, 'slides', edit, async (editor, events, sourceUrl) => {
          const { frame, canvas } = await workspace(editor, filename, 'slides');
          expect(frame.url()).toBe(sourceUrl);
          expect(frame.parentFrame()?.url()).toBe(wrapperUrl);
          await pwExpect(canvas).toBeVisible();
          expect(await slidePosition(frame)).toEqual({ active: 3, total: 3 });
          const setSdkTitle = (title: string) => frame.evaluate(value => { document.body.dataset.sdkTitle = value; }, title);
          const copyTitle = () => selectedSlideText(frame);
          await setSdkTitle(slideTitle);
          const titleControl = await setCopyControl(frame, 'slide-title', prefixed);
          await titleControl.click();
          if (edit) {
            expect(await observeRead(events, 'П2 заголовок', sourceUrl, 'slide-title', prefixed, copyTitle)).toBe(slideTitle);
            await setCopyControl(frame, 'slide-title', prefixed, true);
            await observeRead(events, 'П2 copy отключён при правильном SDK title', sourceUrl, 'slide-title', undefined,
              () => refusal(copyTitle, 'новый текст из буфера'));

            await setSdkTitle('Другой заголовок текущего слайда');
            const body = await setCopyControl(frame, 'slide-body', slideTitle);
            await body.click();
            await observeRead(events, 'П2 скопирован body с совпадающим текстом', sourceUrl, 'slide-body', slideTitle,
              () => refusal(copyTitle, 'Скопирован текст поля заголовка открытого слайда'));

            await setSdkTitle(slideTitle);
            await setCopyControl(frame, 'slide-title', prefixed);
            await titleControl.click();
          }
          const start = events.length;
          expect(await observeRead(events, edit ? 'П2 заголовок восстановлен' : 'П1 повторное открытие', sourceUrl, 'slide-title', prefixed, copyTitle)).toBe(slideTitle);
          expect(await slidePosition(frame)).toEqual({ active: 3, total: 3 });
          sentinels.push(events.slice(start).find(event => event.type === 'paste')?.text ?? '');
        });
      }
      expect(new Set(sentinels).size).toBe(2);
    });
  }, 60_000);
}
