import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { expect, type Page, type Browser, type TestInfo } from '@playwright/test';
import { browserProfile, type BrowserId } from '../../../../automation/runner/browsers';
import { browserIdForProject } from '../../../../automation/runner/selection';
import { withTestCleanup } from '../chat';
import { participantName, withPair } from '../calls-and-stickers/call';
import { groupTile, infoPanel, openGroup } from '../conferences/group';
import { members } from '../group-search/revisions/9c8d8b539f18f332/members';
import { withThree } from '../group-permissions/group-access';
import { groupMessage } from '../group-messages/rendered-group-message';
import { accessPanel, fullAddress, invitationDetails } from '../group-invitations/invited-group';
import { linkSettings, minuteFormats, prepareTimedGroup } from './revisions/5e2f0f3f2ad17695/link';

const sourceUuid = '64612c63-6e2f-4b10-8223-67c952e117df';
const ttl = 120 * 60_000;
type HistoryMarker = { text: string; confirmedAt: number };
type Phase = 'reserved' | 'creating' | 'ready' | 'cleaning' | 'cleaned';
interface Receipt { sourceUuid: string; operationId: string; phase: Phase; stand: string; name: string;
  submitted?: number; createDispatch?: 'armed' | 'possible'; roomId?: string; url?: string; deadline?: number; label?: string; history?: HistoryMarker }

const mountedReceipt = '/run/r7-expiry/w19.json';
const receiptScope = new AsyncLocalStorage<string>();

function baseReceiptPath() {
  return process.env.R7_W19_EXPIRY_STATE ?? mountedReceipt;
}

export function receiptPathForBrowser(base: string, browserId?: BrowserId) {
  const engine = browserId === undefined ? 'chromium' : browserProfile(browserId, {}).engine;
  if (engine === 'chromium') return base;
  const extension = extname(base);
  return base.slice(0, base.length - extension.length) + '.' + engine + extension;
}

export function receiptPath() {
  return checkedReceiptPath(receiptScope.getStore() ?? baseReceiptPath());
}

function checkedReceiptPath(base: string, browserId?: BrowserId) {
  if (!base || !isAbsolute(base) || resolve(base) !== base || !existsSync(dirname(base))) throw Error('Нужен абсолютный путь квитанции в смонтированном приватном каталоге.');
  const path = receiptPathForBrowser(base, browserId);
  const parent = realpathSync(dirname(path));
  let repo = realpathSync(import.meta.dirname);
  while (!existsSync(join(repo, 'automation/runner/accounts.ts'))) {
    const up = dirname(repo);
    if (up === repo) throw Error('Невозможно установить корень проекта.');
    repo = up;
  }
  const outside = relative(repo, parent);
  if (!outside.startsWith('../') || parent !== dirname(path) || (lstatSync(parent).mode & 0o077) !== 0) throw Error('Квитанции нужен отдельный каталог 0700 вне репозитория.');
  if (existsSync(path) && (!lstatSync(path).isFile() || (lstatSync(path).mode & 0o077) !== 0)) throw Error('Квитанция должна быть обычным приватным файлом 0600.');
  return path;
}
// Linux flock releases the per-receipt lease when stdin closes, including when a
// worker exits. Independent containers coordinate through the same mounted volume.
export async function withReceiptLock<T>(body: () => Promise<T>, browserId?: BrowserId): Promise<T> {
  const path = checkedReceiptPath(baseReceiptPath(), browserId);
  const lock = spawn('flock', ['-n', path+'.lock', 'sh', '-c', 'printf L && cat >/dev/null'], { stdio: ['pipe','pipe','ignore'] });
  const finished = new Promise<void>((resolve, reject) => { lock.once('error', reject); lock.once('close', () => resolve()); });
  const acquired = await Promise.race([new Promise<boolean>(resolve => lock.stdout.once('data', () => resolve(true))), finished.then(() => false)]);
  if (!acquired) throw Error('Квитанция уже используется или системная блокировка недоступна.');
  try { return await receiptScope.run(path, body); }
  finally { lock.stdin.end(); await finished; }
}
function save(s: Receipt) {
  const path = receiptPath();
  const temp = join(dirname(path), randomUUID()+'.tmp');
  writeFileSync(temp, JSON.stringify(s), { flag: 'wx', mode: 0o600 });
  renameSync(temp, path);
}
function read(): Receipt {
  const s: Receipt = JSON.parse(readFileSync(receiptPath(), 'utf8'));
  if (s.sourceUuid !== sourceUuid || !/^[0-9a-f-]{36}$/.test(s.operationId) || s.name !== 'TEST_W19_'+s.operationId || s.stand !== new URL(process.env.BASE_URL!).origin || !['reserved','creating','ready','cleaning','cleaned'].includes(s.phase)) throw Error('Приватная квитанция не соответствует UUID, группе или стенду.');
  if (s.url) {
    const url = new URL(s.url);
    if (!['http:', 'https:'].includes(url.protocol) || url.hostname !== new URL(s.stand).hostname || url.username || url.password) throw Error('Адрес квитанции находится вне штатного хоста.');
  }
  if (s.history !== undefined && (!s.history || s.history.text !== markerFor(s) ||
      !Number.isSafeInteger(s.deadline) || !Number.isSafeInteger(s.history.confirmedAt) ||
      s.history.confirmedAt <= 0 || s.history.confirmedAt >= s.deadline!)) {
    throw Error('Не подтверждена привязка контрольного сообщения к операции и сроку ссылки.');
  }
  return s;
}

function markerFor(s: Pick<Receipt, 'operationId'>) {
  return 'TEST_История_' + s.operationId;
}

function originalRoomId(s: Receipt) {
  if (typeof s.roomId !== 'string' || !s.roomId.trim()) {
    throw Error('В квитанции отсутствует исходный идентификатор группы. Требуется ручная сверка.');
  }
  return s.roomId;
}

function readyReceipt(state = read()) {
  if (state.phase !== 'ready' || !state.url || !Number.isSafeInteger(state.deadline) || state.deadline! <= 0) {
    throw Error('Нет подтверждённого адреса или срока приглашения.');
  }
  return { ...state, roomId: originalRoomId(state), url: state.url, deadline: state.deadline! };
}

function requireUnexpired(now: number, deadline: number) {
  if (!Number.isFinite(now)) throw Error('Стенд не подтвердил текущее время.');
  if (now >= deadline) throw Error('Срок ссылки истёк до подтверждения контрольного сообщения в истории.');
}

async function ownerPanel(page: Page, s: Receipt) {
  await page.goto('/chats');
  await openGroup(page, s.name);
  const panel = await infoPanel(page, s.name);
  await expect(panel.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
  return panel;
}
async function verifyPair(peer: Page, s: Receipt) {
  await peer.goto('/chats');
  const list = members(peer);
  await list.open(s.name);
  await list.exact([participantName(1), participantName(2)]);
}

function reserve() {
  const operationId = randomUUID();
  save({sourceUuid,operationId,phase:'reserved',stand:new URL(process.env.BASE_URL!).origin,name:'TEST_W19_'+operationId});
}

// ChatsSearchModel sends the authenticated global search for this exact name.
// A visible sidebar alone does not establish membership or absence.
export async function searchRoom(page: Page, name: string): Promise<string | null> {
  await page.goto('/chats');
  const origin = new URL(page.url()).origin;
  const field = page.getByTestId('users-search-input');
  await expect(field).toHaveValue('');
  const [reply] = await Promise.all([page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === 'GET' && url.origin === origin && url.pathname === '/api/v2/search' &&
      url.searchParams.get('keyword') === name && url.searchParams.get('history') === '1' &&
      url.searchParams.get('page') === '1' && ['0','2'].includes(url.searchParams.get('type') ?? '') &&
      !url.searchParams.has('excludeRoomIds');
  }, {timeout:15_000}), field.fill(name)]);
  if (reply.status() !== 200) throw Error('Стенд не подтвердил поиск своей группы.');
  const list: unknown = (await reply.json()).data?.groups?.list;
  if (!Array.isArray(list)) throw Error('Стенд не вернул список найденных групп.');
  if (list.length === 0) return null;
  const room = list[0];
  if (list.length !== 1 || room?.name !== name || typeof room._id !== 'string' || !room._id) {
    throw Error('Результат поиска своей группы неоднозначен.');
  }
  return room._id;
}

async function searchRoomFromBoth(owner: Page, peer: Page, name: string) {
  const [first, second] = await Promise.all([searchRoom(owner, name), searchRoom(peer, name)]);
  if (first !== second) throw Error('Состав группы не подтверждён обоими участниками.');
  return first;
}

export async function lookupFromBoth(browser: Browser, browserId: BrowserId, owner: Page, name: string) {
  let found: string | null = null;
  await withPair(browser,owner,async peer => {
    found = await searchRoomFromBoth(owner, peer, name);
  }, browserId);
  return found;
}

type ExpiryOperations = { lookup(name:string):Promise<string|null>; stage(): Promise<unknown>; cleanup(): Promise<void>; serverTime(): Promise<number> };
// Caller holds the receipt lease for this transition. A creating receipt always
// resumes the same group, including when the original create reply was lost.
export async function prepareExpiryReceipt(ops: ExpiryOperations): Promise<{readyAfter?: string}> {
  const path = receiptPath();
  if (!existsSync(path)) reserve();
  let current = read();
  let now: number | undefined;
  let expiredWithoutHistory = false;
  if (current.phase === 'ready' && !current.history) {
    const { deadline } = readyReceipt(current);
    now = await ops.serverTime();
    if (!Number.isFinite(now)) throw Error('Стенд не подтвердил текущее время.');
    expiredWithoutHistory = now >= deadline;
  }
  if (current.phase === 'cleaning' || expiredWithoutHistory) {
    originalRoomId(current);
    await ops.cleanup();
    const cleaned = read();
    if (cleaned.phase !== 'cleaned' || cleaned.operationId !== current.operationId) {
      throw Error('Не подтверждено завершение очистки прежней операции.');
    }
    current = cleaned;
    now = undefined;
  }
  if (current.phase === 'cleaned') {
    reserve();
    current = read();
  }
  if (current.phase === 'creating') {
    const found = await ops.lookup(current.name);
    if (found && current.roomId && current.roomId !== found) throw Error('Изменился идентификатор своей группы.');
    if (!found) {
      if (current.createDispatch !== 'armed') {
        throw Error('Отправка запроса создания возможна, но группа ещё не подтверждена. Ожидается сверка операции.');
      }
      // Only a new receipt with the interception explicitly armed proves that
      // no create request left this browser. Legacy creating receipts are unknown.
      delete current.createDispatch;
      current.phase = 'reserved';
      delete current.submitted;
      delete current.url;
      delete current.roomId;
      save(current);
    }
  }
  if (current.phase === 'reserved' || current.phase === 'creating') await ops.stage();
  let state = readyReceipt();
  now ??= await ops.serverTime();
  if (!state.history && current.phase === 'ready') {
    requireUnexpired(now, state.deadline);
    const previous = state;
    await ops.stage();
    state = readyReceipt();
    if (state.operationId !== previous.operationId || state.roomId !== previous.roomId ||
        state.url !== previous.url || state.deadline !== previous.deadline) {
      throw Error('При подтверждении контрольного сообщения изменились реквизиты готовой операции.');
    }
    now = await ops.serverTime();
  }
  if (!state.history) throw Error('В квитанции отсутствует подтверждение контрольного сообщения в истории.');
  if (!Number.isFinite(now)) throw Error('Стенд не подтвердил текущее время.');
  const readyAt = state.deadline + 60_000;
  if (now < readyAt) return {readyAfter:new Date(readyAt).toISOString()};
  if (await ops.lookup(state.name) !== state.roomId) throw Error('Не подтверждён исходный идентификатор своей группы.');
  return {};
}

export async function standTime(owner: Page) {
  const response = await owner.goto('/chats', {timeout:20_000});
  if (!response?.ok() || new URL(response.url()).origin !== new URL(process.env.BASE_URL!).origin) {
    throw Error('Стенд не подтвердил текущее время.');
  }
  const now = Date.parse(await response.headerValue('date') ?? '');
  if (!Number.isFinite(now)) throw Error('В ответе стенда отсутствует корректная дата.');
  return now;
}

export async function beforeRoomDispatch(page: Pick<Page, 'route' | 'url'>, record: () => void) {
  const origin = new URL(page.url()).origin;
  // Playwright may invoke this route from a transport outside the receipt scope.
  const recordInReceiptScope = AsyncLocalStorage.bind(record);
  await page.route(url => url.origin === origin && /^\/api\/v2\/room\/?$/.test(url.pathname), async route => {
    if (route.request().method() === 'POST') {
      try { recordInReceiptScope(); } catch { await route.abort(); return; }
    }
    // Preserve the original UI request, including method, headers and body.
    await route.fallback();
  });
}

async function verifyHistoricalMessage(first: Page, peer: Page, name: string, text: string) {
  for (const actor of [first, peer]) {
    await actor.goto('/chats');
    await openGroup(actor, name);
    await groupMessage(actor, text).assertText();
  }
}

export async function dispatchHistoricalMessage(page: Page, text: string, dispatchTimeout: () => number) {
  const message = groupMessage(page, text);
  // ChatKeyboardInput is visible with contenteditable=false while room data loads.
  await expect(message.editor).toHaveAttribute('contenteditable', 'true');
  await expect(message.editor).toBeEditable();
  await message.editor.fill(text);
  await message.editor.press('Enter', { timeout: dispatchTimeout() });
  await message.assertText();
}

async function seedHistoricalMessage(first: Page, peer: Page, s: Receipt) {
  const { deadline } = readyReceipt();
  const text = markerFor(s);
  const sampledAt = performance.now();
  const serverNow = await standTime(first);
  requireUnexpired(serverNow, deadline);
  await openGroup(first, s.name);
  const history = first.getByTestId('chat-main').getByTestId('messages-list');
  await expect(history).toBeVisible();
  await expect(history).not.toHaveClass(/\bloading__/);
  const message = groupMessage(first, text);
  // If the previous process sent the message but lost the receipt write, reopen
  // the same history and recover the deterministic marker instead of sending it again.
  const lastMessage = groupTile(first, s.name).getByTestId('message-preview-text').filter({ hasText: text });
  if (await lastMessage.count()) await message.assertText();
  if (!await message.row.count()) {
    await dispatchHistoricalMessage(first, text, () => {
      // The Date header has one-second resolution. Include the request and
      // local elapsed time when calculating the remaining dispatch window.
      const conservativeNow = serverNow + Math.ceil(performance.now() - sampledAt) + 1000;
      requireUnexpired(conservativeNow, deadline);
      return Math.min(deadline - conservativeNow, 10_000);
    });
  }
  await verifyHistoricalMessage(first, peer, s.name, text);
  const confirmedAt = await standTime(first);
  requireUnexpired(confirmedAt, deadline);
  s.history = { text, confirmedAt };
  save(s);
}

export type DeadlineProjection = { shownNumeric: number[]; timeZone: 'Europe/Moscow'; expectedEpoch: number; expectedMoscow: string };
export async function stageExpiration(browser: Browser, browserId: BrowserId, first: Page, mark: (step: string, projection?: DeadlineProjection) => void = () => {}) {
  mark('reserve');
  if (!existsSync(receiptPath())) reserve();
  const s = read();
  if (s.phase === 'cleaned' || s.phase === 'cleaning') throw Error('Операция уже использована.');
  mark('verify-roles');
  await withPair(browser, first, async peer => {
    if (s.phase === 'reserved') {
      const wizard = await prepareTimedGroup(first, s.name, mark);
      // Keep interception installed until this dedicated staging page closes,
      // including when the click times out while a submit callback is pending.
      await beforeRoomDispatch(first, () => { s.createDispatch = 'possible'; save(s); });
      s.phase = 'creating'; s.createDispatch = 'armed'; s.submitted = Date.now(); save(s);
      mark('create-group');
      await wizard.form.getByRole('button', { name: /^создать$/i }).click();
      mark('read-invitation');
      const invite = invitationDetails(first);
      await expect(invite.modal).toBeVisible();
      s.url = await fullAddress(invite.link); save(s);
      await invite.close();
    }
    // A previous process may have lost its create reply. Only reread that exact name.
    mark('confirm-owner');
    const info = await ownerPanel(first, s);
    mark('confirm-members');
    await verifyPair(peer, s);
    if (s.phase === 'ready') {
      if (!s.history) {
        if (await searchRoomFromBoth(first, peer, s.name) !== originalRoomId(s)) {
          throw Error('Не подтверждён исходный идентификатор своей группы.');
        }
        mark('confirm-history-before-expiry');
        await seedHistoricalMessage(first, peer, s);
      }
      return;
    }
    mark('confirm-link-and-deadline');
    const ui = accessPanel(info);
    const address = await fullAddress(ui.url);
    if (s.url && s.url !== address) throw Error('Адрес своей группы изменился во время подготовки.');
    const label = (await ui.expiry.innerText()).trim().toLowerCase();
    if (!s.submitted) throw Error('Не подтверждено время команды создания.');
    const candidates = [s.submitted + ttl, s.submitted + ttl + 60_000];
    async function identifyDeadline(shown: string) {
      for (const candidate of candidates) {
        const match = (await minuteFormats(first, candidate)).find(value => shown.includes(value));
        if (match) { s.deadline = Math.floor(candidate/60_000)*60_000; s.label = match; return true; }
      }
      return false;
    }
    if (!await identifyDeadline(label)) {
      const projection: DeadlineProjection = {
        shownNumeric: (label.match(/\d{1,4}/gu) ?? []).slice(0, 7).map(Number),
        timeZone: 'Europe/Moscow', expectedEpoch: candidates[0],
        expectedMoscow: new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short' }).format(candidates[0]),
      };
      mark('confirm-deadline-in-settings', projection);
      // RoomLink currently formats the hour with milliseconds instead of minutes.
      // The owner settings display the server link's own createdAt + duration minutes.
      const settings = await linkSettings(first, s.name);
      await expect(settings.current).toHaveText('2 часа');
      await expect(settings.until).toBeVisible();
      const stored = (await settings.until.innerText()).trim().toLowerCase();
      if (!await identifyDeadline(stored)) throw Error('Время из настроек не соответствует времени команды создания ссылки.');
    }
    mark('confirm-room-id');
    const roomId = await searchRoomFromBoth(first, peer, s.name);
    if (!roomId || (s.roomId !== undefined && s.roomId !== roomId)) {
      throw Error('Не подтверждён исходный идентификатор своей группы.');
    }
    s.roomId = roomId;
    s.url = address; s.phase = 'ready'; save(s);
    mark('confirm-history-before-expiry');
    await seedHistoricalMessage(first, peer, s);
  }, browserId);
  return { sourceUuid, operationId: s.operationId, phase: s.phase, readyAfter: new Date(s.deadline!+60_000).toISOString() };
}

export async function beforeRoomDelete(page: Pick<Page, 'route'>, stand: string, roomId: string, record: () => void) {
  const recordInReceiptScope = AsyncLocalStorage.bind(record);
  const path = '/api/v2/room/' + encodeURIComponent(roomId);
  const matches = (value: string) => {
    const url = new URL(value);
    return url.origin === stand && url.pathname === path;
  };
  let reportBlocked!: (error: Error) => void;
  const blocked = new Promise<Error>(resolve => { reportBlocked = resolve; });
  let armed = false;
  let handled = false;
  await page.route('**/*', async route => {
    const request = route.request();
    if (request.method() !== 'DELETE') {
      await route.fallback();
      return;
    }

    let failure: Error | undefined;
    if (!armed || handled || !matches(request.url())) {
      failure = Error('Не подтверждён исходный идентификатор своей группы.');
    } else {
      try { recordInReceiptScope(); }
      catch { failure = Error('Не удалось сохранить квитанцию перед удалением своей группы.'); }
    }
    handled = true;
    if (failure) {
      try { await route.abort('blockedbyclient'); }
      finally { reportBlocked(failure); }
      return;
    }
    await route.fallback();
  });
  return { matches, blocked, arm() { armed = true; } };
}

type RoomCleanupOperations = {
  searchOwner(): Promise<string | null>;
  searchPeer(): Promise<string | null>;
  searchThird(): Promise<string | null>;
  remove(roomId: string, record: () => void): Promise<void>;
};

export async function completeExpiryCleanup(s: Receipt, ops: RoomCleanupOperations) {
  const roomId = originalRoomId(s);
  const found = await ops.searchOwner();
  if (!found && s.phase !== 'cleaning') throw Error('Не подтверждена собственная группа перед удалением.');
  if (found) {
    if (roomId !== found) throw Error('Не подтверждён исходный идентификатор своей группы.');
    await ops.remove(roomId, () => { s.phase = 'cleaning'; save(s); });
  }
  if (await ops.searchOwner() || await ops.searchPeer() || await ops.searchThird()) {
    throw Error('После удаления группа по-прежнему найдена средством поиска.');
  }
  s.phase = 'cleaned'; delete s.url; save(s);
}

async function removeOwnerGroup(browser: Browser, page: Page, peer: Page, third: Page, s: Receipt) {
  // Service workers can bypass page routing. Use the same signed-in owner in
  // a fresh context that blocks them and closes with the cleanup attempt.
  const context = await browser.newContext({
    baseURL: s.stand, locale: 'ru-RU', serviceWorkers: 'block',
    storageState: await page.context().storageState(),
  });
  try {
    const recovery = await context.newPage();
    await completeExpiryCleanup(s, {
      searchOwner: () => searchRoom(recovery, s.name),
      searchPeer: () => searchRoom(peer, s.name),
      searchThird: () => searchRoom(third, s.name),
      async remove(roomId, record) {
        const info = await ownerPanel(recovery, s);
        const { matches, blocked, arm } = await beforeRoomDelete(recovery, s.stand, roomId, record);
        await Promise.race([
          (async () => {
            await info.getByTestId('action-button-delete-room').click();
            const confirm = recovery.getByTestId('modal').filter({ hasText: 'Вы действительно хотите удалить группу?' })
              .getByRole('button', { name: /^да$/i });
            await expect(confirm).toBeVisible();
            arm();
            const [deleted] = await Promise.all([
              recovery.waitForResponse(response => response.request().method() === 'DELETE' && matches(response.url()),
                { timeout: 15_000 }),
              confirm.click(),
            ]);
            if (!deleted.ok()) throw Error('Стенд не подтвердил удаление своей группы.');
          })(),
          blocked.then(error => { throw error; }),
        ]);
      },
    });
  } finally { await context.close(); }
}

export async function cleanupExpiration(browser: Browser, browserId: BrowserId, owner: Page) {
  const state = read();
  if (state.phase === 'cleaned') return;
  if (state.phase === 'reserved') { state.phase = 'cleaned'; save(state); return; }
  await withThree(browser, owner, (peer, third) => removeOwnerGroup(browser, owner, peer, third, state), browserId);
}

export async function withPreparedExpiration(browser: Browser, first: Page, testInfo: TestInfo,
  body: (f: { name: string; third: Page; deadline: number; url: string; controlText: string }) => Promise<void>) {
  const browserId = browserIdForProject(testInfo.project.name);
  return withReceiptLock(async () => {
    const s = readyReceipt();
    if (!s.history) throw Error('В квитанции отсутствует подтверждение контрольного сообщения в истории.');
    if (await standTime(first) < s.deadline+60_000) throw Error('Окно истечения ещё не наступило. Группа сохранена для назначенного прогона.');
    const ready = { name: s.name, deadline: s.deadline, url: s.url, controlText: s.history.text };
    await withThree(browser, first, async (peer, third) => {
      let failed = false;
      await withTestCleanup({ page: first, testInfo, cleanup: async () => {
        if (!failed || testInfo.retry >= testInfo.project.retries) await removeOwnerGroup(browser, first, peer, third, s);
      } }, async () => {
        try {
          if (await searchRoomFromBoth(first, peer, s.name) !== s.roomId) {
            throw Error('Не подтверждён исходный идентификатор своей группы.');
          }
          await ownerPanel(first, s);
          await verifyPair(peer, s);
          await verifyHistoricalMessage(first, peer, ready.name, ready.controlText);
          await expect(groupTile(third, s.name)).toHaveCount(0);
          await body({ ...ready, third });
        }
        catch (err) { failed = true; throw err; }
      });
    }, browserId);
  }, browserId);
}
