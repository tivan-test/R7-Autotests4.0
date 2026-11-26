import { expect, type Page } from '@playwright/test';


const landing = new WeakMap<Page, string>();
type Document = { Id: string | number; Name: string; DirectoryId: string | number };
type Folder = { Id: string | number; Documents: Document[] | null };

async function diskResults(disk: Page, filename: string) {
  const first = landing.get(disk);
  if (first) await disk.goto(first);
  else landing.set(disk, disk.url());
  const input = disk.getByRole('banner').getByRole('combobox');
  await expect(input).toBeEditable();
  const [response] = await Promise.all([
    disk.waitForResponse(reply => {
      const url = new URL(reply.url());
      return reply.request().method() === 'GET' && url.pathname.endsWith('/DocumentDirectory/Search') &&
        url.searchParams.get('text') === filename;
    }, { timeout: 15_000 }),
    (async () => { await input.fill(filename); await input.press('Enter'); })(),
  ]);
  expect(response.ok()).toBe(true);
  await expect.poll(() => {
    const url = new URL(disk.url());
    return [...url.searchParams.values(), ...url.pathname.split('/').map(decodeURIComponent)].includes(filename) ||
      [...new URLSearchParams(url.hash.split('?')[1] ?? '').values()].includes(filename);
  }).toBe(true);
  const result = await response.json();
  const records: Document[] = [];
  function collect(value: unknown) {
    if (!value || typeof value !== 'object') return;
    if ('Name' in value && value.Name === filename && 'Id' in value && 'DirectoryId' in value) records.push(value as Document);
    else Object.values(value).forEach(collect);
  }
  collect(result.Document);
  return { titles: disk.getByText(filename, { exact: true }).filter({ visible: true }), records, url: new URL(response.url()) };
}

export function singleDiskRecord(records: Document[], filename: string) {
  const exact = records.filter(record => record.Name === filename);
  if (exact.length !== 1 || !/^[\w-]+$/.test(String(exact[0].Id ?? '')) ||
      !/^[\w-]+$/.test(String(exact[0].DirectoryId ?? ''))) {
    throw Error('Диск не подтвердил единственные ID и каталог тестового файла.');
  }
  return exact[0];
}

export async function expectDiskNameAbsent(disk: Page, filename: string) {
  const search = await diskResults(disk, filename);
  expect(search.records).toHaveLength(0);
  await expect(search.titles).toHaveCount(0);
}

export async function recoverDiskFileId(disk: Page, filename: string) {
  let result: Awaited<ReturnType<typeof diskResults>> | undefined;
  await expect.poll(async () => {
    result = await diskResults(disk, filename);
    return result.records.length;
  }, { timeout: 15_000, message: 'Восстановление ID собственного TEST_-файла по точному имени' }).toBeGreaterThan(0);
  if (!result) throw Error('Не удалось установить каталог собственного файла.');
  const record = singleDiskRecord(result.records, filename);
  await expect.poll(() => folderHasFile(disk, result!.url, record)).toBe(true);
  return String(record.Id);
}

export async function searchDiskFile(disk: Page, filename: string) {
  return (await diskResults(disk, filename)).titles;
}

async function folderHasFile(disk: Page, searchUrl: URL, record: Document) {
  // The active folder listing is authoritative while the global search index may still contain a removed item.
  const url = new URL('Get', searchUrl);
  url.search = new URLSearchParams({ id: String(record.DirectoryId), sortField: '0', sortOrder: '1' }).toString();
  const response = await disk.request.get(url.href, { maxRedirects: 0, timeout: 6000 });
  try {
    expect(response.ok(), 'Чтение исходного каталога Диска текущей сессией').toBe(true);
    const folders: Folder[] = await response.json();
    const folder = folders.find(item => String(item.Id) === String(record.DirectoryId));
    if (!folder || !('Documents' in folder) || !(folder.Documents === null || Array.isArray(folder.Documents))) {
      throw Error('Сервер Диска не подтвердил исходный каталог и список его документов.');
    }
    const sameId = folder.Documents?.find(doc => String(doc.Id) === String(record.Id));
    if (sameId && sameId.Name !== record.Name) throw Error('Имя файла с сохранённым ID изменилось.');
    return !!sameId;
  } finally { await response.dispose(); }
}

export function isSingleFileDelete(body: unknown, id: string) {
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 || !('Ids' in body)) return false;
  const ids = body.Ids;
  return Array.isArray(ids) && ids.length === 1 &&
    (typeof ids[0] === 'string' || typeof ids[0] === 'number') && String(ids[0]) === id;
}

export async function removeDiskFile(disk: Page, filename: string, id: string) {
  if (!/^[\w-]+$/.test(id)) throw Error('Некорректный ID подтверждённого файла.');
  const search = await diskResults(disk, filename);
  const record = singleDiskRecord(search.records, filename);
  expect(String(record.Id), 'ID текущего файла в исходном каталоге').toBe(id);
  await expect.poll(() => folderHasFile(disk, search.url, record)).toBe(true);

  const resolve = async () => {
    for (const title of await search.titles.elementHandles()) {
      // Техдолг: tr[data-row-id]; проверен: уникален и работает; таблица исходного ответа поиска Р7-Диск.
      if (await title.evaluate((el, key) => el instanceof Element && el.closest('tr[data-row-id]')?.getAttribute('data-row-id') === key, id)) return title;
      await title.dispose();
    }
  };
  await expect.poll(async () => {
    const hit = await resolve();
    if (!hit) return false;
    await hit.dispose();
    return true;
  }).toBe(true);
  const target = await resolve();
  if (!target) throw Error('Строка собственного файла переместилась.');
  try { await target.click({ button: 'right' }); } finally { await target.dispose(); }
  const remove = disk.getByRole('menu').getByRole('menuitem', { name: 'Удалить', exact: true });
  const deleteUrl = (url: URL) => url.origin === search.url.origin && url.pathname.endsWith('/Documents/Delete');
  const guard: Parameters<Page['route']>[1] = async route => {
    const request = route.request();
    let safe = false;
    try {
      safe = request.method() === 'POST' && !new URL(request.url()).search && isSingleFileDelete(request.postDataJSON(), id);
    } catch { /* A malformed request cannot be sent. */ }
    if (safe) await route.continue();
    else await route.abort('blockedbyclient');
  };
  await disk.route(deleteUrl, guard);
  try {
    const [reply] = await Promise.all([
      disk.waitForResponse(response => deleteUrl(new URL(response.url())) && response.request().method() === 'POST', { timeout: 12_000 }),
      remove.click(),
    ]);
    expect(isSingleFileDelete(reply.request().postDataJSON(), id)).toBe(true);
    expect(reply.ok()).toBe(true);
    expect(await reply.json(), 'Диск подтвердил удаление адресного файла').toBe(true);
  } finally {
    await disk.unroute(deleteUrl, guard);
  }
  await expect.poll(() => folderHasFile(disk, search.url, record), { timeout: 12_000 }).toBe(false);
}
