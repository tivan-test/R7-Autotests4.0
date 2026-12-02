import { revealIncomingRow } from '../../../chat-map/reveal-incoming-row';
import { expectDiskNameAbsent, recoverDiskFileId, removeDiskFile } from '../../../chat-events/disk-search';
import { expect, type Browser, type Locator, type Page, type Request, type TestInfo } from '@playwright/test';
import { diskFileIntent } from '../../../chat-events/disk-receipt';
import { applicationItem } from '../../../favorites-and-menu';
import { openPeerChat, withTestCleanup, type PeerChat } from '../../../chat';
import { fileDialog, menuOptionIn, openFileMenu } from '../../../attachment-ui';
import { loadedHistory } from '../../loaded-history';
import { automaticWordName, removeGeneratedWord, wordMime } from '../../generated-word';
import { fileSends } from '../../file-sends';
import { attachmentTray, expectEmptyDraft } from '../../../chat-dialogs/empty-draft';
import { withPair } from '../../../calls-and-stickers/call';
import { peerView } from '../../../chat-map/new-private-message';
import { observeOwnSends } from '../../../chat-map/confirmed-message';

export const kinds = {
  diagram: { word: 'Схема', form: 'Создание Схемы', command: 'Создать схему', type: 'DRAW_DOCUMENT', done: 'Схема создана' },
  autoDoc: { word: 'Документ', form: 'Создание Документа', command: 'Создать документ', type: 'TEXT_DOCUMENT', done: 'Документ создан' },
};
export type FileKind = keyof typeof kinds;

export async function collaborativeForm(chat: PeerChat, kind: FileKind) {
  await expectEmptyDraft(chat);
  const menu = await openFileMenu(chat);
  await menuOptionIn(menu, kinds[kind].command).click();
  const dialog = fileDialog(chat.page);
  await expect(dialog.getByText(kinds[kind].form, { exact: true })).toBeVisible();
  const field = dialog.getByRole('textbox');
  await expect(field).toHaveValue('');
  return { dialog, field };
}

async function diskWindow(page: Page) {
  const item = await applicationItem(page, 'Диск');
  const [disk] = await Promise.all([page.waitForEvent('popup'), item.click()]);
  try {
    await expect(disk.getByRole('banner').getByRole('combobox'), 'Готовность поиска Р7-Диска').toBeEditable({ timeout: 20_000 });
    return disk;
  } catch (error) {
    await disk.close();
    throw error;
  }
}

type FileFixture = {
  chat: PeerChat; dialog: Locator; field: Locator; name: string; filename: string; kind: FileKind; preview: Locator; mime: string; assertUnsent(): Promise<void>;
  fillCaption(text: string): Promise<void>; outgoingCardIds(): Promise<string[]>; guest?: Page; receive(): Promise<Locator>; send(): Promise<Locator>; create(): Promise<void>; created(): Promise<void>;
  closeNotice(): Promise<void>; prepareDraft(): Promise<void>;
};

export async function withFile(page: Page, testInfo: TestInfo, kind: FileKind, browser: Browser | undefined,
  body: (f: FileFixture) => Promise<void>) {
  async function run(guest?: Page) {
    const transport = observeOwnSends(page);
    const observed = fileSends(page);
    const history = guest ? await peerView(guest) : undefined;
    const name = 'TEST_' + kinds[kind].word + '_' + crypto.randomUUID();
    let filename = kind === 'diagram' ? name + '.draw' : '';
    let mime = '';
    const disk = await diskWindow(page);
    try {
      if (kind === 'diagram') await expectDiskNameAbsent(disk, filename);
      const chat = await openPeerChat(page);
      const priorIds = await loadedHistory(chat);
      const { dialog, field } = await collaborativeForm(chat, kind);
      const tray = attachmentTray(chat);
      const preview = () => tray.getByRole('listitem').filter({ has: page.getByText(filename, { exact: true }) });
      const confirmedIds = new Set<string>();
      let caption: string | undefined;
      let receipt: ReturnType<typeof diskFileIntent> | undefined;
      let recordId: string | undefined;
      function rowById(list: Locator, id: string) {
        if (!/^[\w-]+$/.test(id)) throw Error('Некорректный серверный ID сообщения.');
        const escaped = id.replace(/^([0-9])/, (_, digit: string) => '\\3' + digit + ' ');
        // Техдолг: #VALUE; проверен: уникален и работает; серверный ID элемента MessageTemplateWrapper.
        return list.getByTestId('message-bubble-wrapper').and(list.page().locator(`#${escaped}`));
      }
      // Техдолг: .r7DocumentFragment__QFvcN; проверен: уникален и работает; название находится внутри фрагмента карточки документа.
      const documentTitle = () => page.locator('.r7DocumentFragment__QFvcN').getByText(filename, { exact: true });
      const unsettled = page.getByTestId('message-status-sending').or(page.getByTestId('message-status-send-error'));
      async function outgoingCardIds(settledOnly = false) {
        let cards = chat.history.getByTestId('message-bubble-wrapper').filter({ has: documentTitle(), visible: true });
        if (settledOnly) cards = cards.filter({ hasNot: unsettled });
        return cards.evaluateAll(items => items.filter(item => /\boutgoing__/.test(item.className) &&
          item.getAttribute('data-option') === 'r7-document').map(item => item.id));
      }
      let submitted = false;
      const f: FileFixture = { chat, dialog, field, name, get filename() { return filename; }, get mime() { return mime; }, kind, get preview() { return preview(); }, guest,
        outgoingCardIds,
        async assertUnsent() {
          if (!recordId) throw Error('Нет ID файла для проверки черновика.');
          await loadedHistory(chat);
          await expect(chat.history.getByTestId('message-bubble-wrapper').filter({ has: documentTitle() })).toHaveCount(0);
          expect(observed(recordId)).toHaveLength(0);
        },
        async fillCaption(text) {
          await expect(chat.input).toHaveText('');
          caption = text;
          await chat.input.fill(text);
        },
        async receive() {
          if (!history) throw Error('Для чтения карточки нужен П2.');
          expect(confirmedIds.size).toBe(1);
          return revealIncomingRow(history, rowById(history, [...confirmedIds][0]));
        }, async create() {
          if (kind === 'diagram') receipt = diskFileIntent(testInfo, filename);
          let request: Request | undefined;
          let receiptError: unknown;
          const capture = (req: Request) => {
            if (request || req.method() !== 'POST' || !/\/create\/?$/.test(new URL(req.url()).pathname)) return;
            let data;
            try { data = req.postDataJSON(); } catch { return; }
            if (data?.type !== kinds[kind].type || typeof data.name !== 'string' ||
                !(kind === 'diagram' ? data.name === name : automaticWordName.test(data.name))) return;
            request = req;
            if (kind === 'autoDoc') {
              filename = data.name + '.docx';
              try { receipt = diskFileIntent(testInfo, filename); } catch (error) { receiptError = error; }
            }
          };
          page.on('request', capture);
          try {
            const [response, click] = await Promise.allSettled([
              page.waitForResponse(reply => !!request && reply.request() === request, { timeout: 15_000 }).then(async reply => {
                expect(reply.ok()).toBe(true);
                const payload = await reply.json();
                const record = payload.data ?? payload;
                const validId = typeof record.id === 'string' ? /^[\w-]+$/.test(record.id) :
                  typeof record.id === 'number' && Number.isSafeInteger(record.id) && record.id >= 0;
                const requested = reply.request().postDataJSON().name;
                if (!validId || ![requested, filename].includes(record.name)) throw Error('Не подтверждён свой документ в ответе создания.');
                recordId = String(record.id);
                mime = record.mimeType ?? '';
                receipt?.created(recordId);
                if (receiptError) throw receiptError;
                if (kind === 'autoDoc') expect(mime).toBe(wordMime);
              }),
              dialog.getByRole('button', { name: /^создать$/i }).click(),
            ]);
            if (click.status === 'rejected') throw click.reason;
            if (response.status === 'rejected') throw response.reason;
          } finally { page.off('request', capture); }
        }, async created() {
          await expect(dialog.getByText(kinds[kind].done, { exact: true })).toBeVisible();
          await expect(dialog).toContainText(kind === 'diagram' ? name : filename.slice(0, -5));
        }, async closeNotice() {
          await dialog.getByRole('button', { name: /^закрыть$/i }).click();
          await expect(dialog).toBeHidden();
        }, async prepareDraft() {
          await field.fill(name);
          await f.create();
          await f.created();
          await f.closeNotice();
          await expect(preview()).toBeVisible();
        }, async send() {
          await loadedHistory(chat);
          expect(await outgoingCardIds()).toEqual([]);
          submitted = true;
          await transport(() => page.getByTestId('chat-keyboard-send-button').click(), id => confirmedIds.add(id));
          expect(confirmedIds.size).toBe(1);
          const row = rowById(chat.history, [...confirmedIds][0]);
          await expect(row).toHaveClass(/\boutgoing__/);
          await expect(row).toHaveAttribute('data-option', 'r7-document');
          await expect(row.getByText(filename, { exact: true })).toBeVisible();
          return row;
        } };
      await withTestCleanup({ page, testInfo, cleanup: async () => {
        const failures: unknown[] = [];
        async function attempt(action: () => Promise<void>) {
          try { await action(); } catch (error) { failures.push(error); }
        }
        await attempt(async () => {
          if (await dialog.isVisible()) await dialog.getByRole('button', { name: /^закрыть$|^отменить$/i }).click();
        });
        await attempt(async () => {
          await expect(chat.chat).toHaveAttribute('data-state', 'active');
          if (filename && await preview().isVisible()) {
            await preview().getByRole('button').click();
            await expect(preview()).toHaveCount(0);
          }
        });
        await attempt(async () => {
          if (caption === undefined) return;
          await expect(chat.chat).toHaveAttribute('data-state', 'active');
          if ((await chat.input.textContent()) === caption) {
            await chat.input.fill('');
            await expect(chat.input).toHaveText('');
          }
        });
        // «Создать» и «Закрыть» также могут ошибочно отправить карточку до явной отправки.
        if (filename && (receipt || recordId || submitted)) await attempt(async () => {
          if (submitted && !confirmedIds.size) {
            try {
              await expect.poll(() => confirmedIds.size, { timeout: 10_000, message: 'Сервер подтверждает ID собственной отправки' }).toBeGreaterThan(0);
            } catch {
              // После потери подтверждения поиск использует исходные ID и точное имя файла.
            }
          }
          async function freshCards(settledOnly: boolean) {
            return [...new Set(await outgoingCardIds(settledOnly))].filter(id => !priorIds.includes(id));
          }
          const sameChat = await chat.chat.getAttribute('data-state') === 'active';
          // До ответа сервера _id карточки может содержать localID. Сохраняем только число собственных карточек.
          const seenCount = sameChat ? (await freshCards(false)).length : 0;
          await page.goto(chat.chatUrl);
          if ((await chat.chat.getAttribute('data-state')) !== 'active') await chat.chat.click();
          await expect(chat.chat).toHaveAttribute('data-state', 'active');
          await loadedHistory(chat);
          async function removeMessage(id: string) {
            expect(priorIds).not.toContain(id);
            const sent = rowById(chat.history, id).filter({ has: documentTitle(), hasNot: unsettled });
            await expect(sent).toHaveClass(/\boutgoing__/);
            await expect(sent).toHaveAttribute('data-option', 'r7-document');
            const recipient = history && rowById(history, id);
            if (recipient) await attempt(async () => {
              await revealIncomingRow(history!, recipient);
              await expect(recipient.getByText(filename, { exact: true })).toBeVisible();
            });
            const menu = page.getByTestId('context-menu').filter({ visible: true });
            const modal = page.getByTestId('modal').filter({ hasText: /удалить это сообщение/i });
            try {
              await sent.getByTestId('message-bubble').click({ button: 'right' });
              await menu.getByText('Удалить', { exact: true }).click();
              const both = modal.getByText('Удалить для всех', { exact: true });
              const checkbox = modal.getByRole('checkbox', { includeHidden: true });
              await expect(both).toBeVisible();
              if (!(await checkbox.isChecked())) await both.click();
              await expect(checkbox).toBeChecked();
              await modal.getByRole('button', { name: /^да$/i }).click();
              await expect(rowById(chat.history, id)).toHaveCount(0);
              if (recipient) await expect(recipient).toHaveCount(0);
            } finally {
              if (await modal.isVisible() || await menu.isVisible()) await page.keyboard.press('Escape');
            }
          }
          if (kind === 'autoDoc') {
            // A generated name can belong to someone else's file. Only a file-ID-bound echo authorizes deletion.
            if (!recordId) return;
            const sends = observed(recordId);
            if (sends.length) {
              await expect.poll(() => observed(recordId!).every(item => !!item.serverId)).toBe(true);
              for (const item of observed(recordId)) await attempt(() => removeMessage(item.serverId!));
            }
            if (seenCount > sends.length) throw Error('Одноимённые сообщения сохранены без привязки к ID своего документа.');
            return;
          }
          const minimum = Math.max(seenCount, submitted && !confirmedIds.size ? 1 : 0);
          try {
            if (minimum) {
              await expect.poll(async () => (await freshCards(true)).length, {
                timeout: 10_000, message: 'Повторная загрузка свежих исходящих карточек ' + filename,
              }).toBeGreaterThanOrEqual(minimum);
            }
          } finally {
            for (const id of confirmedIds) await attempt(() => removeMessage(id));
          }
          const remaining = (await freshCards(true)).filter(id => !confirmedIds.has(id));
          if (remaining.length === 1) await removeMessage(remaining[0]);
          if (remaining.length > 1) {
            throw Error('Неоднозначные новые карточки ' + filename + '. ID для восстановления: ' + remaining.join(', '));
          }
        });
        if (receipt || recordId || (kind === 'autoDoc' && filename)) await attempt(async () => {
          if (kind === 'autoDoc' && !recordId) throw Error('Создание запрошено, подтверждённый ID документа отсутствует: ' + filename);
          const id = recordId ?? await recoverDiskFileId(disk, filename);
          await attempt(async () => receipt?.created(id));
          if (kind === 'autoDoc') await removeGeneratedWord(disk, { id, filename, mime: wordMime });
          else await removeDiskFile(disk, filename, id);
          receipt?.removed();
        });
        if (failures.length) throw new AggregateError(failures, 'Ошибки очистки созданных данных: ' + failures.map(String).join(' | '));
      } }, () => body(f));
    } finally { await disk.close(); }
  }
  if (browser) await withPair(browser, page, run);
  else await run();
}
