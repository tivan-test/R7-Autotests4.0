import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { participantName, withPersonalCall } from '../calls-and-stickers/call';

export function callsEntry(page: Page, name: string) {
  // Техдолг: .calls-list__item; проверен: уникален и работает; CallItem.byName. Нужен testid строки журнала для конкретного собеседника.
  return page.locator('.calls-list__item').filter({ has: page.getByText(name, { exact: true }), visible: true });
}

export function selection(page: Page) {
  const entry = callsEntry(page, participantName(2));
  // Техдолг: .contact-header__timestamp; проверен: уникален и работает; CallItem. Нужен testid времени последнего звонка.
  const timestamp = entry.locator('.contact-header__timestamp');
  // Техдолг: .js-selected-close; проверен: уникален и работает; CallList.SelectionTools. Нужен testid отмены выделения.
  const close = page.locator('.js-selected-close').filter({ visible: true });
  // Техдолг: .js-delete-select-calls; проверен: уникален и работает; CallList.SelectionTools. Нужен testid корзины выбранных строк.
  const trash = page.locator('.js-delete-select-calls').filter({ visible: true });
  // Техдолг: .popup--call-delete; проверен: уникален и работает; CallList.DeleteHistoryContactModal. Нужен testid подтверждения удаления истории.
  const modal = page.locator('.popup--call-delete').filter({ visible: true });
  // Техдолг: .js-cancel-btn; проверен: уникален и работает; CallList.DeleteHistoryContactModal. Нужен testid отмены запроса.
  const cancel = modal.locator('.js-cancel-btn');
  // Техдолг: .calls-list__checkbox; проверен: уникален и работает; CallItem. Нужен testid области выделения строки.
  const check = entry.locator('.calls-list__checkbox');
  const checked = () => check.evaluate(el => el instanceof HTMLInputElement ? el.checked : Boolean(el.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked));
  return { entry, timestamp, trash, modal, cancel, close, check, checked };
}

// Opening the native history triggers these two read requests. Retain only opaque
// event identities in memory; the authored assertions still use the visible UI.
async function peerHistorySnapshot(page: Page) {
  const loaded = page.waitForResponse(r => r.request().method() === 'GET' && r.status() === 200 &&
    new URL(r.url()).origin === new URL(page.url()).origin && /\/user\/callHistory\/1$/.test(new URL(r.url()).pathname), { timeout: 15_000 });
  const [response] = await Promise.all([loaded, page.goto('/calls')]);
  const recent = (await response.json()).data?.list;
  if (!Array.isArray(recent)) throw Error('Интерфейс не получил исходный список звонков.');
  // Техдолг: .js-calls-recent и .calls-list__item; проверен: уникален и работает; CallsSidebarView, нужен testid загруженной истории.
  const rows = page.locator('.js-calls-recent').locator('.calls-list__item');
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(recent.length);
  const entry = callsEntry(page, participantName(2));
  if (!(await entry.count())) return new Set<string>();
  await expect(entry).toHaveCount(1);
  const details = page.waitForResponse(r => r.request().method() === 'GET' && r.status() === 200 &&
    new URL(r.url()).origin === new URL(page.url()).origin && /\/user\/conference\/list\/[^/]+\/0\/[^/]+$/.test(new URL(r.url()).pathname), { timeout: 15_000 });
  const [opened] = await Promise.all([details, entry.click()]);
  const calls = (await opened.json()).data?.conferences;
  if (!Array.isArray(calls)) throw Error('Не получены детали звонков выбранного П2.');
  const ids = new Set<string>();
  for (const item of calls) {
    if (!['number', 'string'].includes(typeof item._id) || !String(item._id).length || ids.has(String(item._id))) {
      throw Error('Детали звонков не содержат различных идентификаторов событий.');
    }
    ids.add(String(item._id));
  }
  // Техдолг: .calls-history-list__item; проверен: уникален и работает; CallsHistoryItemView, нужен testid отдельного вызова.
  const rendered = page.locator('.calls-history-list__item').filter({ visible: true });
  await expect(rendered).toHaveCount(ids.size);
  return ids;
}

export async function withSelectedHistory(browser: Browser, page: Page, testInfo: TestInfo,
  body: (ui: ReturnType<typeof selection>, time: string) => Promise<void>) {
  const readClock = () => page.evaluate(() => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(Date.now()));
  const baseline = await peerHistorySnapshot(page);
  let before = '';
  let after = '';
  await withPersonalCall(browser, page, testInfo, async call => {
    before = await readClock();
    await call.dial();
    await call.ringing();
    await call.hangup.click();
    await expect(call.peer.modal).toBeHidden();
    after = await readClock();
  });
  const updated = await peerHistorySnapshot(page);
  const newCalls = [...updated].filter(id => !baseline.has(id));
  expect(newCalls.length, 'В деталях П2 появился ровно один вызов относительно исходной истории').toBe(1);

  await expect(page).toHaveURL(/\/calls(?:[/?#]|$)/);
  const ui = selection(page);
  await expect(ui.entry).toBeVisible();
  await expect.poll(async () => [before, after].includes((await ui.timestamp.innerText()).trim())).toBe(true);
  const known = (await ui.timestamp.innerText()).trim();
  // Техдолг: .js-menu-sidebar; проверен: уникален и работает; CallList. Нужен testid меню действий в разделе звонков.
  await page.locator('.js-menu-sidebar').filter({ visible: true }).click();
  const choose = page.locator('[data-option="select-all"]').filter({ visible: true });
  await expect(choose).toContainText('Выбрать');
  await choose.click();
  try {
    await expect(ui.check).toBeVisible();
    await expect.poll(ui.checked).toBe(false);
    await body(ui, known);
  } finally {
    if (await ui.modal.isVisible()) await ui.cancel.click();
    if (await ui.close.isVisible()) await ui.close.click();
  }
}
