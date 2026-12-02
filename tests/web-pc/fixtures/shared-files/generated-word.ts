import { expect, type Page } from '@playwright/test';
import { isSingleFileDelete, searchDiskFile } from '../chat-events/disk-search';

export const automaticWordName = /^Документ_\d{2}\.\d{2}\.\d{4}_\d{2}:\d{2}:\d{2}$/;
export const wordMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type OwnedWord = { id: string; filename: string; mime: string };
type DiskRow = { Id: string | number; DirectoryId: string | number; OwnerId: string | number; Name: string; MimeType: string };
const identifier = (value: unknown) => typeof value === 'string' ? /^[\w-]+$/.test(value) :
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function diskRows(value: unknown): DiskRow[] {
  if (!value || typeof value !== 'object') return [];
  if ('Name' in value && 'Id' in value) return [value as DiskRow];
  return Object.values(value).flatMap(diskRows);
}

export async function removeGeneratedWord(disk: Page, own: OwnedWord) {
  expect(identifier(own.id) && own.filename.endsWith('.docx') && automaticWordName.test(own.filename.slice(0, -5))).toBe(true);
  expect(own.mime).toBe(wordMime);
  const origin = new URL(disk.url()).origin;
  const [reply, titles] = await Promise.all([
    disk.waitForResponse(response => {
      const url = new URL(response.url());
      return response.request().method() === 'GET' && url.origin === origin &&
        url.pathname.endsWith('/DocumentDirectory/Search') && url.searchParams.get('text') === own.filename;
    }),
    searchDiskFile(disk, own.filename),
  ]);
  expect(reply.ok()).toBe(true);
  const hits = diskRows((await reply.json()).Document).filter(row => String(row.Id) === own.id);
  expect(hits, 'Одна строка с ID, подтверждённым при создании документа').toHaveLength(1);
  const record = hits[0];
  expect(record.Name).toBe(own.filename);
  expect(record.MimeType).toBe(own.mime);
  expect(identifier(record.OwnerId) && identifier(record.DirectoryId)).toBe(true);

  const folderUrl = new URL('Get', reply.url());
  folderUrl.search = new URLSearchParams({ id: String(record.DirectoryId), sortField: '0', sortOrder: '1' }).toString();
  async function inOwnedFolder() {
    const response = await disk.request.get(folderUrl.href, { maxRedirects: 0, timeout: 6000 });
    try {
      expect(response.ok()).toBe(true);
      const folders: { Id: number | string; Documents: DiskRow[] | null }[] = await response.json();
      const folder = folders.find(item => String(item.Id) === String(record.DirectoryId));
      if (!folder || !(Array.isArray(folder.Documents) || folder.Documents === null)) throw Error('Не получен исходный каталог своего документа.');
      const matches = (folder.Documents ?? []).filter(row => String(row.Id) === own.id);
      if (!matches.length) return false;
      expect(matches).toHaveLength(1);
      expect(matches[0].Name).toBe(record.Name);
      expect(matches[0].MimeType).toBe(record.MimeType);
      expect(String(matches[0].OwnerId)).toBe(String(record.OwnerId));
      return true;
    } finally { await response.dispose(); }
  }
  await expect.poll(inOwnedFolder).toBe(true);
  async function targetRow() {
    const handles = await titles.elementHandles();
    const matches = [];
    for (const title of handles) {
      // Техдолг: tr[data-row-id]; проверен: уникален и работает; ID строки Р7-Диск из ответа поиска.
      if (await title.evaluate((el, id) => el instanceof Element && el.closest('tr[data-row-id]')?.getAttribute('data-row-id') === id, own.id)) matches.push(title);
      else await title.dispose();
    }
    if (matches.length === 1) return matches[0];
    for (const handle of matches) await handle.dispose();
  }
  await expect.poll(async () => {
    const target = await targetRow();
    if (!target) return false;
    await target.dispose();
    return true;
  }).toBe(true);
  const target = await targetRow();
  if (!target) throw Error('Строка документа с подтверждённым ID переместилась.');
  try { await target.click({ button: 'right' }); } finally { await target.dispose(); }
  const remove = disk.getByRole('menu').getByRole('menuitem', { name: 'Удалить', exact: true });
  const endpoint = (url: URL) => url.origin === origin && url.pathname.endsWith('/Documents/Delete');
  const guard: Parameters<Page['route']>[1] = async route => {
    const request = route.request();
    let safe = false;
    try {
      safe = request.method() === 'POST' && !new URL(request.url()).search && isSingleFileDelete(request.postDataJSON(), own.id);
    } catch { /* Unparseable request must not reach the server. */ }
    if (safe) await route.continue();
    else await route.abort('blockedbyclient');
  };
  await disk.route(endpoint, guard);
  try {
    const [deleted] = await Promise.all([
      disk.waitForResponse(response => endpoint(new URL(response.url())) && response.request().method() === 'POST', { timeout: 12_000 }),
      remove.click(),
    ]);
    expect(deleted.ok() && isSingleFileDelete(deleted.request().postDataJSON(), own.id)).toBe(true);
    expect(await deleted.json()).toBe(true);
  } finally { await disk.unroute(endpoint, guard); }
  await expect.poll(inOwnedFolder).toBe(false);
}
