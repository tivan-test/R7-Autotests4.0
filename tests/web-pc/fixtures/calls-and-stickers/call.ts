import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { participant } from '../../../../automation/runner/accounts';
import { browserIdForProject } from '../../../../automation/runner/selection';
import { diagnostic } from './diagnostic';
import { withTestCleanup } from '../chat';

export function participantName(n: 1 | 2) {
  const value = process.env[`R7_USER${n}_FULL_NAME`]?.trim();
  if (!value) throw Error(`Не указано имя тестового участника П${n}.`);
  return value;
}

async function confirmAccount(page: Page, name: string) {
  await page.goto('/contacts');
  const avatar = page.getByTestId('header-profile-avatar');
  await avatar.click();
  // Техдолг: .user-profile; проверен: уникален и работает; нужен testid собственной панели профиля.
  const profile = page.locator('.user-profile');
  await expect(profile.getByText(name, { exact: true })).toBeVisible();
  await page.goto('/chats');
  await expect(page.getByTestId('chats-list')).toBeVisible();
}

export async function withPair(browser: Browser, first: Page, body: (second: Page) => Promise<void>,
  browserId = browserIdForProject(test.info().project.name)) {
  first.setDefaultTimeout(10_000);
  first.setDefaultNavigationTimeout(20_000);
  const p1 = participantName(1);
  const p2 = participantName(2);
  expect(p1, 'П1 и П2 имеют разные имена тестовых аккаунтов').not.toBe(p2);
  const context = await participant(browser, 2, { browserId });
  try {
    context.setDefaultTimeout(10_000);
    context.setDefaultNavigationTimeout(20_000);
    const second = await context.newPage();
    expect(first.context()).not.toBe(context);
    await Promise.all([confirmAccount(first, p1), confirmAccount(second, p2)]);
    await body(second);
  } finally {
    await context.close();
  }
}

export function callModal(page: Page) {
  // Техдолг: .calls-modal-wrapper; проверен: уникален и работает; CallModalPart. Нужен testid окна входящего или исходящего звонка.
  const modal = page.locator('.calls-modal-wrapper').filter({ visible: true });
  // Техдолг: .js-finish-call; проверен: уникален и работает; CallModalPart. Нужен testid завершения вызова.
  const hangup = modal.locator('.js-finish-call').filter({ visible: true });
  // Техдолг: .js-start-audio-call; проверен: уникален и работает; CallModalPart. Нужен testid ответа.
  const answer = modal.locator('.js-start-audio-call').filter({ visible: true });
  return { modal, answer, hangup };
}

export function callView(page: Page) {
  // Техдолг: #callingview; проверен: уникален и работает; ConferencePage. Нужен testid активной конференции.
  return page.locator('#callingview').filter({ visible: true });
}

export function startButton(page: Page) {
  // Техдолг: .js-btn-audiocall; проверен: уникален и работает; DialogHeaderPersonal/CallModalPart. Нужен testid телефонной трубки.
  return page.getByTestId('chat-main').locator('.js-btn-audiocall').filter({ visible: true });
}

function peerTile(page: Page, name: string) {
  return page.getByTestId('chats-list').getByTestId('chat-item').filter({
    has: page.getByTestId('chat-name').getByText(name, { exact: true }),
  });
}

export async function withPersonalCall(browser: Browser, page: Page, testInfo: TestInfo,
  body: (call: ReturnType<typeof personalCall>) => Promise<void>) {
  await withPair(browser, page, async second => {
    const chat = peerTile(page, participantName(2));
    await expect(chat).toHaveCount(1);
    await expect(chat.getByTestId('chat-details')).toHaveClass(/\bcontact-private\b/);
    await chat.click();
    await expect(chat).toHaveAttribute('data-state', 'active');
    for (const p of [page, second]) {
      await expect(callModal(p).modal).toBeHidden();
      await expect(callView(p)).toBeHidden();
    }
    const call = personalCall(page, second);
    await withTestCleanup({ page, testInfo, cleanup: call.cleanup }, async () => {
      try { await body(call); }
      catch (error) {
        await Promise.all([diagnostic(page, 'personal-p1-failure', error), diagnostic(second, 'personal-p2-failure', error)]);
        throw error;
      }
    });
  });
}

function personalCall(page: Page, second: Page) {
  const { modal, answer } = callModal(page);
  const peer = callModal(second);
  const start = startButton(page);
  const outgoing = modal.filter({ hasText: /Исходящий/i }).filter({
    has: page.getByText(participantName(2), { exact: true }),
  });
  // Техдолг: .js-finish-call; проверен: уникален и работает; завершение в исходящем CallModalPart.
  const hangup = outgoing.locator('.js-finish-call').filter({ visible: true });
  let initiated = false;
  return {
    outgoing, peer, start, hangup,
    async dial() {
      await expect(start).toHaveAttribute('data-spika-title', /^Начать звонок(?: без модерации)?$/i);
      await diagnostic(page, 'personal-before-call');
      initiated = true;
      await start.click();
    },
    async ringing() {
      await expect(outgoing).toBeVisible({ timeout: 15_000 });
      await expect(hangup).toBeVisible();
      await expect(peer.modal.getByText(participantName(1), { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(peer.modal).toContainText(/Входящий/i);
      await expect(peer.answer).toBeVisible();
    },
    async cleanup() {
      if (!initiated) return;
      if (await hangup.isVisible() && !await answer.isVisible()) {
        await hangup.click();
      } else if (await peer.answer.isVisible() && await peer.modal.getByText(participantName(1), { exact: true }).isVisible()) {
        await peer.hangup.click();
      }
      for (const [p, other] of [[page, participantName(2)], [second, participantName(1)]] as const) {
        const active = callView(p).filter({ has: p.getByText(other, { exact: true }) });
        if (await active.isVisible()) {
          // Техдолг: .js-tools-finish-call; проверен: уникален и работает; нужен testid выхода из собственной конференции.
          await active.locator('.js-tools-finish-call').filter({ visible: true }).click();
          const finish = p.getByText('Завершить звонок у всех участников', { exact: true }).filter({ visible: true });
          if (await finish.isVisible()) await finish.click();
        }
      }
      for (const p of [page, second]) {
        await expect(callModal(p).modal).toBeHidden();
        await expect(callView(p)).toBeHidden();
      }
    },
  };
}
