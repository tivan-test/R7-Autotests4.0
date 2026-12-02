import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { applicationItem } from '../favorites-and-menu';
import { openPeerChat, withTestCleanup, type PeerChat } from '../chat';
import { fileDialog, menuOptionIn, openFileMenu } from '../attachment-ui';
import { attachmentTray, expectEmptyDraft } from '../chat-dialogs/empty-draft';
import { withPair } from '../calls-and-stickers/call';
import { ownMessage, peerView } from '../chat-map/new-private-message';

export const kinds = {
  sheet: { word: 'Таблица', form: 'Создание Таблицы', command: 'Создать таблицу', ext: 'xlsx', done: 'Таблица создана' },
  slides: { word: 'Презентация', form: 'Создание Презентации', command: 'Создать презентацию', ext: 'pptx', done: 'Презентация создана' },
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

type CollaborativeFile = {
  chat: PeerChat; dialog: Locator; field: Locator; name: string; filename: string; kind: FileKind; preview: Locator;
  guest?: Page; receive(): Locator; send(): Promise<Locator>; create(): Promise<void>; created(): Promise<void>;
  closeNotice(): Promise<void>; prepareDraft(): Promise<void>;
};

export async function withCollaborativeFile(page: Page, testInfo: TestInfo, kind: FileKind, browser: Browser | undefined,
  body: (f: CollaborativeFile) => Promise<void>) {
  async function run(guest?: Page) {
    const history = guest ? await peerView(guest) : undefined;
    const name = 'TEST_' + kinds[kind].word + '_' + crypto.randomUUID();
    const filename = name + '.' + kinds[kind].ext;
    const disk = await diskWindow(page);
    try {
      const absent = await searchFile(disk, filename);
      await expect(absent).toHaveCount(0);
      const chat = await openPeerChat(page);
      const { dialog, field } = await collaborativeForm(chat, kind);
      const tray = attachmentTray(chat);
      const preview = tray.getByRole('listitem').filter({ has: page.getByText(filename, { exact: true }) });
      const identity = await ownMessage(chat, page.getByText(filename, { exact: true }));
      let fileCreated = false;
      let submitted = false;
      const f: CollaborativeFile = { chat, dialog, field, name, filename, kind, preview, guest,
        receive() {
          if (!history) throw Error('Для чтения карточки нужен П2.');
          return identity.incoming(history);
        }, async create() {
          fileCreated = true;
          await dialog.getByRole('button', { name: /^создать$/i }).click();
        }, async created() {
          await expect(dialog.getByText(kinds[kind].done, { exact: true })).toBeVisible();
          await expect(dialog).toContainText(name);
        }, async closeNotice() {
          await dialog.getByRole('button', { name: /^закрыть$/i }).click();
          await expect(dialog).toBeHidden();
        }, async prepareDraft() {
          await field.fill(name);
          await f.create();
          await f.created();
          await f.closeNotice();
          await expect(preview).toBeVisible();
        }, async send() {
          submitted = true;
          await page.getByTestId('chat-keyboard-send-button').click();
          const row = await identity.identify();
          await expect(row).toHaveAttribute('data-option', 'r7-document');
          return row;
        } };
      await withTestCleanup({ page, testInfo, cleanup: async () => {
        try {
          if (await dialog.isVisible()) {
            const cancel = dialog.getByRole('button', { name: /^закрыть$|^отменить$/i });
            if (await cancel.isVisible()) await cancel.click();
          }
          if (await preview.isVisible()) {
            await expect(preview.getByText(filename, { exact: true })).toBeVisible();
            await preview.getByRole('button').click();
            await expect(preview).toHaveCount(0);
          }
          if (submitted) await identity.cleanup();
        } finally { if (fileCreated) await removeDiskFile(disk, filename); }
      } }, () => body(f));
    } finally { await disk.close(); }
  }
  if (browser) await withPair(browser, page, run);
  else await run();
}

export async function openCard(page: Page, row: Locator, filename: string, edit: boolean, clicked?: () => Promise<void>) {
  const card = row.getByText(filename, { exact: true });
  const dialog = fileDialog(page).filter({ hasText: /Открытие документа/i });
  let opened: Page | undefined;
  const capture = (p: Page) => { opened = p; };
  page.on('popup', capture);
  try {
    await card.click();
    await expect.poll(async () => !!opened || await dialog.isVisible()).toBe(true);
    async function choose() {
      if (await dialog.isVisible()) await dialog.getByRole('button', { name: edit ? /^открыть$/i : /^только для чтения$/i }).click();
      await expect.poll(() => !!opened).toBe(true);
    }
    if (clicked) await clicked();
    return { choose, editor: () => { if (!opened) throw Error('Не открыто окно редактора.'); return opened; },
      async close() { page.off('popup', capture); if (opened && !opened.isClosed()) await opened.close(); } };
  } catch (error) { page.off('popup', capture); if (opened) await opened.close(); throw error; }
}
