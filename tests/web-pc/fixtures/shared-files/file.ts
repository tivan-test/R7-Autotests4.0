import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { applicationItem } from '../favorites-and-menu';
import { openPeerChat, withTestCleanup, type PeerChat } from '../chat';
import { fileDialog, menuOptionIn, openFileMenu } from '../attachment-ui';
import { attachmentTray, expectEmptyDraft } from '../chat-dialogs/empty-draft';
import { withPair } from '../calls-and-stickers/call';
import { ownMessage, peerView } from '../chat-map/new-private-message';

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
  await expect(disk.getByText(/^Использовано(?:\s|:|$)/i).filter({ visible: true })).toBeVisible();
  return disk;
}

async function searchFile(disk: Page, filename: string) {
  const input = disk.getByRole('searchbox').or(disk.getByPlaceholder(/поиск|найти/i)).filter({ visible: true });
  await expect(input).toBeEditable();
  await input.fill(filename);
  await input.press('Enter');
  return disk.getByText(filename, { exact: true }).filter({ visible: true });
}

async function removeDiskFile(disk: Page, filename: string) {
  const file = await searchFile(disk, filename);
  await expect(file).toBeVisible();
  await file.click({ button: 'right' });
  const remove = disk.getByRole('menuitem', { name: /^удалить$|^в корзину$/i }).or(disk.getByText(/^удалить$|^в корзину$/i)).filter({ visible: true });
  await remove.click();
  const modal = disk.getByRole('dialog').filter({ hasText: filename });
  await expect.poll(async () => await modal.isVisible() || !(await file.isVisible())).toBe(true);
  if (await modal.isVisible()) {
    await modal.getByRole('button', { name: /^удалить$|^да$|^в корзину$/i }).click();
  }
  await expect(file).toHaveCount(0);
}

type FileFixture = { chat: PeerChat; name: string; filename: string; mime: string; field: Locator; dialog: Locator; preview: Locator;
  guest?: Page; create(): Promise<void>; created(): Promise<void>; closeNotice(): Promise<void>; prepareDraft(): Promise<void>;
  send(): Promise<Locator>; receive(): Locator };

export async function withFile(page: Page, testInfo: TestInfo, kind: FileKind, browser: Browser | undefined,
  body: (file: FileFixture) => Promise<void>) {
  async function run(guest?: Page) {
    const history = guest ? await peerView(guest) : undefined;
    const chat = await openPeerChat(page);
    const disk = await diskWindow(page);
    try {
      const name = 'TEST_' + kinds[kind].word + '_' + crypto.randomUUID();
      if (kind === 'diagram') await expect(await searchFile(disk, name)).toHaveCount(0);
      const { dialog, field } = await collaborativeForm(chat, kind);
      const tray = attachmentTray(chat);
      let filename = '', mime = '', submitted = false;
      let identity: Awaited<ReturnType<typeof ownMessage>> | undefined;
      const f: FileFixture = { chat, name, get filename() { return filename; }, get mime() { return mime; }, dialog, field, guest,
        get preview() { return tray.getByRole('listitem').filter({ has: page.getByText(filename || name, { exact:true }) }); },
        async create() {
          const [reply] = await Promise.all([page.waitForResponse(response => {
            const req = response.request();
            if (req.method() !== 'POST' || !/\/create\/?$/.test(new URL(response.url()).pathname)) return false;
            const data = req.postDataJSON();
            return data?.type === kinds[kind].type && (kind === 'autoDoc' ? /^Документ_\d{2}\.\d{2}\.\d{4}_\d{2}:\d{2}:\d{2}$/.test(data.name) : data.name === name);
          }), dialog.getByRole('button', { name: /^создать$/i }).click()]);
          expect(reply.ok(), 'Сервер подтвердил создание файла указанного типа').toBe(true);
          const json = await reply.json();
          const record = json.data ?? json;
          const sentName = reply.request().postDataJSON().name;
          if (typeof record.name !== 'string' || !record.id || !(record.name === sentName || record.name.startsWith(sentName+'.'))) throw Error('Ответ создания не подтверждает имя и ID своей схемы или документа.');
          filename = record.name; mime = record.mimeType ?? '';
          identity = await ownMessage(chat, page.getByText(filename,{ exact:true }));
        }, async created() { await expect(dialog.getByText(kinds[kind].done,{exact:true})).toBeVisible(); },
        async closeNotice() { await dialog.getByRole('button',{name:/^закрыть$/i}).click(); await expect(dialog).toBeHidden(); },
        async prepareDraft() { await field.fill(name); await f.create(); await f.created(); await f.closeNotice(); await expect(f.preview).toBeVisible(); },
        async send() {
          if (!identity) throw Error('Созданный файл ещё не идентифицирован.');
          submitted=true; await page.getByTestId('chat-keyboard-send-button').click();
          const row=await identity.identify(); await expect(row).toHaveAttribute('data-option','r7-document'); return row;
        }, receive() { if (!history || !identity) throw Error('Нет собственной отправленной карточки для проверки у П2.'); return identity.incoming(history); }
      };
      await withTestCleanup({ page, testInfo, cleanup: async () => {
        try {
          if (await dialog.isVisible()) await dialog.getByRole('button', {name:/^закрыть$|^отменить$/i}).click();
          if (filename && await f.preview.isVisible()) { await f.preview.getByRole('button').click(); await expect(f.preview).toHaveCount(0); }
          if (submitted && identity) await identity.cleanup();
        } finally { if (filename) await removeDiskFile(disk,filename); }
      } }, () => body(f));
    } finally { await disk.close(); }
  }
  if (browser) await withPair(browser,page,run); else await run();
}
