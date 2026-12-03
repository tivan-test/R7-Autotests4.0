import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { openPeerChat, withTestCleanup } from '../chat';
import { callModal, callView, participantName, startButton } from '../calls-and-stickers/call';

import { participant, openPreparedSession } from '../../../../automation/runner/accounts';
import type { BrowserId } from '../../../../automation/runner/browsers';
import { browserIdForProject } from '../../../../automation/runner/selection';

async function withHistoryActors(browser: Browser, first: Page, browserId: BrowserId, body: (second: Page) => Promise<void>) {
  const context = await participant(browser, 2, { browserId });
  try {
    const second = await context.newPage();
    for (const [page, n] of [[first, 1], [second, 2]] as const) {
      expect(await openPreparedSession(page)).toBe(true);
      await page.getByTestId('header-profile-avatar').click();
      // Техдолг: .user-profile; проверен: уникален и работает; PopupProfilePart подтверждает владельца сессии.
      const profile = page.locator('.user-profile');
      await expect(profile.getByText(participantName(n), { exact: true })).toBeVisible();
      await page.getByTestId('header-profile-avatar').click();
      await expect(profile).toBeHidden();
    }
    await body(second);
  } finally { await context.close(); }
}

export function historyList(page: Page, peerName: string) {
  // Техдолг: #chat-contacts; проверен: уникален и работает; раздел CallList.
  const section = page.locator('#chat-contacts');
  const title = section.getByText('Звонки', { exact: true });
  // Техдолг: .js-calls-recent; проверен: уникален и работает; список CallList.
  const list = section.locator('.js-calls-recent');
  // Техдолг: .calls-list__item; проверен: уникален и работает; ограничиваем непустыми строками CallItem.
  const items = list.locator('.calls-list__item');
  // Техдолг: .contact-header__name; проверен: уникален и работает; имя внутри CallItem.
  const names = page.locator('.contact-header__name');
  const rows = items.filter({ has: names });
  const peer = rows.filter({ has: names.and(page.getByText(peerName, { exact: true })) });
  // Техдолг: .contact-header__timestamp; проверен: уникален и работает; дата последнего звонка в CallItem.
  const timestamp = peer.locator('.contact-header__timestamp');
  // Техдолг: .calls-list__last-call-state; проверен: уникален и работает; подпись последнего звонка CallItem.
  const direction = peer.locator('.calls-list__last-call-state');
  // Техдолг: .js-menu-sidebar; проверен: уникален и работает; состояние загрузки и меню CallList.
  const actions = section.locator('.js-menu-sidebar');
  // Техдолг: .calls-recent; проверен: уникален и работает; область последних вызовов из шаблона CallsSidebarView.
  const recent = section.locator('.calls-recent');
  // Техдолг: .offline-loader-sidebar; проверен: уникален и работает; загрузчики только списка последних вызовов.
  const loading = recent.locator('.offline-loader-sidebar').filter({ visible: true });
  // Техдолг: .calls-list__checkbox; проверен: уникален и работает; подпись отметки в каждой строке CallItem.
  const boxes = rows.locator('.calls-list__checkbox');
  // Техдолг: .calls-list__checkbox; проверен: уникален и работает; выбираем отметку только тестового контакта.
  const peerBox = peer.locator('.calls-list__checkbox');
  const checked = boxes.getByRole('checkbox', { checked: true, includeHidden: true });
  const select = page.locator('[data-option="select-all"]').filter({ visible: true });
  // Техдолг: .js-delete-select-calls; проверен: уникален и работает; корзина выбранных строк CallList.
  const trash = section.locator('.js-delete-select-calls');
  // Техдолг: .popup--call-delete; проверен: уникален и работает; подтверждение для выбранных чатов CallList.
  const ownDeleteDialog = page.locator('.popup--call-delete').filter({ visible: true });
  const confirm = ownDeleteDialog.filter({
    has: page.getByText('Удалить всю историю звонков в выбранном чате?', { exact: true }),
  });
  // Техдолг: .js-cancel-btn; проверен: уникален и работает; CallDeletePopupTemplate привязывает роль отмены независимо от заголовка и перевода.
  const dismissDelete = ownDeleteDialog.locator('.js-cancel-btn');
  const cancel = confirm.getByRole('button', { name: 'Отменить', exact: true });
  const remove = confirm.getByRole('button', { name: 'Удалить', exact: true });
  // Техдолг: #calls-history; проверен: уникален и работает; журнал текущего контакта CallHistoryContent.
  const details = page.locator('#calls-history');
  // Техдолг: .calls-history-list__item; проверен: уникален и работает; фактические записи выбранного чата CallHistoryItem.
  const calls = details.locator('.calls-history-list__item');
  // Техдолг: .calls-history__day; проверен: уникален и работает; группировка журнала CallHistoryDayItem.
  const today = details.locator('.calls-history__day').filter({ has: page.getByText('Сегодня', { exact: true }) });
  // Техдолг: .calls-history-list__time; проверен: уникален и работает; время начала каждой записи за сегодня.
  const times = today.locator('.calls-history-list__time');
  return {
    title, list, rows, peer, timestamp, direction, actions, select, boxes, checked, trash, confirm, cancel, remove, times, calls, peerBox, ownDeleteDialog, dismissDelete,
    populatedCount: () => items.evaluateAll(elements => elements.filter(el => el.childElementCount > 0).length),
    async open() {
      await page.getByTestId('sidebar-calls-link').click();
      await expect(page).toHaveURL(/\/calls(?:[/?#]|$)/);
      await expect(title).toBeVisible();
      await expect(list).toBeAttached();
      await expect(loading).toHaveCount(0);
      await expect.poll(async () => {
        const populated = await items.evaluateAll(elements => elements.some(el => el.childElementCount > 0));
        const expected = populated ? 'heading__icon--settings' : 'heading__icon--settings-no-active';
        return (await actions.getAttribute('class'))?.split(/\s+/).includes(expected);
      }).toBe(true);
    },
    async openDetails() {
      await peer.click();
      await expect(details).toBeVisible();
      await expect(calls).not.toHaveCount(0);
    },
    async selectPeer() {
      await actions.click();
      await expect(select).toHaveText('Выбрать');
      await select.click();
      await expect(checked).toHaveCount(0);
      await peerBox.click();
      await expect(peerBox.getByRole('checkbox', { includeHidden: true })).toBeChecked();
      await expect(checked).toHaveCount(1);
    },
  };
}

function browserMinute(page: Page) {
  return page.evaluate(() => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date()));
}

export async function withHistoryCall(browser: Browser, page: Page, testInfo: TestInfo,
  observer: 1 | 2, requireEmpty: boolean,
  body: (history: ReturnType<typeof historyList>, time: RegExp, verifyNewEntry: () => Promise<void>) => Promise<void>) {
  await withHistoryActors(browser, page, browserIdForProject(testInfo.project.name), async second => {
    const observerPage = observer === 1 ? page : second;
    const history = historyList(observerPage, participantName(observer === 1 ? 2 : 1));
    // Leave the previous document before subscribing so a response from a discarded document cannot match.
    await observerPage.goto('about:blank');
    const [recentResponse] = await Promise.all([
      observerPage.waitForResponse(response => response.request().method() === 'GET' &&
        /\/user\/callHistory\/1\/?$/.test(new URL(response.url()).pathname)),
      observerPage.goto('/calls'),
    ]);
    expect(recentResponse.ok(), 'Приложение загрузило первую страницу истории.').toBe(true);
    const recentPage = (await recentResponse.json()).data?.list;
    if (!Array.isArray(recentPage)) throw Error('Загрузка списка истории не подтверждена.');
    await expect(history.list).toBeAttached();
    await expect.poll(history.populatedCount).toBe(recentPage.length);
    if (requireEmpty) {
      expect(await history.populatedCount(), 'Нужен П1 с изначально пустой историей звонков. Существующая история сохранена.').toBe(0);
    }
    let before: string[] = [];
    if (await history.peer.count()) {
      await history.openDetails();
      before = await history.times.allTextContents();
    }
    if (observer === 2) await second.getByTestId('sidebar-chats-link').click();
    await openPeerChat(page);
    const outgoing = callModal(page);
    const incoming = callModal(second);
    const ours = outgoing.modal.filter({ has: page.getByText(participantName(2), { exact: true }), hasText: /Исходящий/i });
    // Техдолг: .js-finish-call; проверен: уникален и работает; завершение в исходящем CallModalPart.
    const hangup = ours.locator('.js-finish-call').filter({ visible: true });
    await expect(outgoing.modal).toBeHidden();
    await expect(incoming.modal).toBeHidden();
    await expect(callView(page)).toBeHidden();
    await expect(callView(second)).toBeHidden();
    await expect(history.ownDeleteDialog).toBeHidden();
    let started = false;
    await withTestCleanup({ page, testInfo, cleanup: async () => {
      try {
        if (!started) return;
        if (await hangup.isVisible() && !(await outgoing.answer.isVisible())) {
          await hangup.click();
        } else if (await incoming.answer.isVisible() && await incoming.modal.getByText(participantName(1), { exact: true }).isVisible()) {
          await incoming.hangup.click();
        }
        for (const [actor, other] of [[page, participantName(2)], [second, participantName(1)]] as const) {
          const active = callView(actor).filter({ has: actor.getByText(other, { exact: true }) });
          if (await active.isVisible()) {
            // Техдолг: .js-tools-finish-call; проверен: уникален и работает; выход из своего активного вызова по ConferencePage.
            await active.locator('.js-tools-finish-call').filter({ visible: true }).click();
            const finish = actor.getByText('Завершить звонок у всех участников', { exact: true }).filter({ visible: true });
            if (await finish.isVisible()) await finish.click();
          }
        }
        for (const actor of [page, second]) {
          await expect(callModal(actor).modal).toBeHidden();
          await expect(callView(actor)).toBeHidden();
        }
      } finally {
        if (await history.ownDeleteDialog.isVisible()) {
          await history.dismissDelete.click();
          await expect(history.ownDeleteDialog).toBeHidden();
        }
      }
    } }, async () => {
      const start = startButton(page);
      await expect(start).toHaveAttribute('data-spika-title', /^Начать звонок(?: без модерации)?$/i);
      const minutes = new Set([await browserMinute(observerPage)]);
      started = true;
      await start.click();
      await expect(ours).toBeVisible();
      await expect(incoming.modal.getByText(participantName(1), { exact: true })).toBeVisible();
      await expect(incoming.modal).toContainText(/Входящий/i);
      await expect(incoming.answer).toBeVisible();
      minutes.add(await browserMinute(observerPage));
      await hangup.click();
      await expect(ours).toBeHidden();
      await expect(incoming.modal).toBeHidden();
      const time = new RegExp('(?:^|[^0-9])(?:' + [...minutes].join('|') + ')(?:$|[^0-9])');
      const priorCount = before.filter(value => time.test(value)).length;
      async function verifyNewEntry() {
        await history.openDetails();
        await expect(history.times.filter({ hasText: time })).toHaveCount(priorCount + 1);
      }
      await body(history, time, verifyNewEntry);
    });
  });
}
