import { expect, test, type Page } from '@playwright/test';
import { diagnostic } from '../../diagnostic';
import { channelWizard } from '../../../chat-dialogs/channel-wizard';
import { callModal, callView, participantName, startButton } from '../../call';

function groupTile(page: Page, name: string) {
  return page.getByTestId('chats-list').getByTestId('chat-item').filter({
    has: page.getByTestId('chat-name').getByText(name, { exact: true }),
  });
}

async function openGroup(page: Page, name: string) {
  const tile = groupTile(page, name);
  await expect(tile).toHaveCount(1);
  await tile.click();
  await expect(tile).toHaveAttribute('data-state', 'active');
  await expect(page.getByTestId('chat-main').getByTestId('chat-keyboard-input')).toBeVisible();
}

async function infoPanel(page: Page, group: string) {
  const panel = page.getByTestId('chat-info-panel');
  if (!(await panel.isVisible())) {
    // Техдолг: .js-info-panel-switch; проверен: уникален и работает; нужен testid переключателя сведений текущего чата.
    await page.getByTestId('chat-main').locator('.js-info-panel-switch').click();
  }
  await expect(panel.getByTestId('chat-info-panel-room-info').getByText(group, { exact: true })).toBeVisible();
  return panel;
}

export function ownedGroup(page: Page) {
  const name = `TEST_W05_${crypto.randomUUID()}`;
  let creationAttempted = false;
  return {
    name,
    async create() {
      const wizard = channelWizard(page);
      await wizard.openGroup();
      await expect(groupTile(page, name)).toHaveCount(0);
      await expect(wizard.form.getByLabel('Информационный канал', { exact: true })).not.toBeChecked();
      await wizard.name.fill(name);
      await wizard.next.click();
      // Техдолг: .component-ui__radio; проверен: уникален и работает; RG-0016. Нужен testid выбора типа звонка.
      const unmoderated = wizard.form.locator('.component-ui__radio').filter({ hasText: 'Звонок без модерации' });
      await expect(unmoderated.getByRole('radio')).toBeChecked();
      const hide = wizard.form.getByTestId('hide-participants-switch-wrapper');
      if (!(await hide.getByLabel('Скрыть участников без видео и аудио', { exact: true }).isChecked())) {
        await hide.getByText('Скрыть участников без видео и аудио', { exact: true }).click();
      }
      await expect(hide.getByLabel('Скрыть участников без видео и аудио', { exact: true })).toBeChecked();
      for (const label of ['Внешняя ссылка', 'Добавочный номер']) {
        const setting = wizard.form.getByLabel(label, { exact: true });
        if (await setting.isChecked()) await wizard.form.getByText(label, { exact: true }).click();
        await expect(setting).not.toBeChecked();
      }
      await wizard.next.click();
      await expect(wizard.form.getByText('Разрешения', { exact: true })).toBeVisible();
      await wizard.next.click();
      const contacts = wizard.form.getByTestId('contact-list');
      const selected = contacts.getByTestId('contact-list-item').and(page.locator('[data-state="checked"]'));
      await expect(selected).toHaveCount(0);
      await wizard.form.getByTestId('add-participants-search-input').fill(participantName(2));
      const peer = contacts.getByTestId('contact-list-item').filter({
        has: page.getByTestId('participant-title').getByText(participantName(2), { exact: true }),
      });
      await peer.click();
      await expect(peer).toHaveAttribute('data-state', 'checked');
      await expect(selected).toHaveCount(1);
      await expect(wizard.form.getByTestId('chip-item')).toHaveCount(1);
      creationAttempted = true;
      await wizard.form.getByRole('button', { name: /^создать$/i }).click();
      await expect(wizard.form).toBeHidden();
      await openGroup(page, name);
      const info = await infoPanel(page, name);
      await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
      await info.getByTestId('action-button-close-info-panel').click();
    },
    async confirmMembers(second: Page) {
      await second.goto('/chats');
      await openGroup(second, name);
      const info = await infoPanel(second, name);
      const open = info.getByTestId('action-button-open-room-members');
      await expect(open).toContainText('Участники группы');
      await open.click();
      const details = second.getByTestId('info-panel-details');
      await expect(details.getByText('Участники группы', { exact: true })).toBeVisible();
      const rows = details.getByTestId('participant').getByTestId('participant-title');
      await expect(rows).toHaveCount(2);
      await expect.poll(() => rows.allInnerTexts().then(names =>
        names.map(text => text.replace(/^\s*\(я\)\s*/i, '').trim()).sort()
      )).toEqual([participantName(1), participantName(2)].sort());
      await second.goto('/chats');
      await openGroup(second, name);
    },
    async remove() {
      if (!creationAttempted) return;
      const recovery = await page.context().newPage();
      recovery.setDefaultTimeout(8_000);
      recovery.setDefaultNavigationTimeout(15_000);
      try {
        await recovery.goto('/chats');
        await openGroup(recovery, name);
        const info = await infoPanel(recovery, name);
        await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
        const remove = info.getByTestId('action-button-delete-room');
        await expect(remove).toContainText('Удалить группу');
        await remove.click();
        const modal = recovery.getByTestId('modal').filter({ visible: true });
        await expect(modal).toContainText('Вы действительно хотите удалить группу?');
        await modal.getByRole('button', { name: /^да$/i }).click();
        await expect(groupTile(recovery, name)).toHaveCount(0);
      } finally { await recovery.close(); }
    },
  };
}

export { confirmDevices } from '../../media-devices';

export function conference(page: Page, name: string) {
  const view = callView(page).filter({ has: page.getByText(name, { exact: true }) });
  // Техдолг: .js-tools-camera; проверен: уникален и работает; CallControlBlock. Нужен testid кнопки камеры.
  const camera = view.locator('.js-tools-camera').filter({ visible: true });
  // Техдолг: .js-tools-microphone; проверен: уникален и работает; CallControlBlock. Нужен testid кнопки микрофона.
  const microphone = view.locator('.js-tools-microphone').filter({ visible: true });
  // Техдолг: .js-conference-participants-count; проверен: уникален и работает; CallStateBlock. Нужен testid количества подключённых.
  const connected = view.locator('.js-conference-participants-count').filter({ visible: true });
  // Техдолг: #js-conference-video; проверен: уникален и работает; CallParticipantsBlock. Нужен testid представления звонка.
  const grid = view.locator('#js-conference-video');
  const gridMode = /\bconference-window__container--mosaic-video\b/;
  const control = (kind: 'camera' | 'microphone') => kind === 'camera' ? camera : microphone;
  return {
    view, connected, grid,
    async visiblePeerTileId() {
      const label = grid.getByText(participantName(2), { exact: true });
      await expect(label).toBeVisible();
      return label.evaluate(element => {
        const tile = element.closest('[id^="participant-"]');
        if (!tile || !tile.className.toString().includes('conference-participant')) throw Error('Плитка П2 без ожидаемого идентификатора.');
        return tile.id;
      });
    },
    tileVisible(id: string) {
      return grid.evaluate((grid, id) => {
        const tile = document.getElementById(id);
        if (!tile || !grid.contains(tile)) return false;
        const box = tile.getBoundingClientRect();
        const view = grid.getBoundingClientRect();
        return tile.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          Math.min(box.right, view.right) > Math.max(box.left, view.left) &&
          Math.min(box.bottom, view.bottom) > Math.max(box.top, view.top);
      }, id);
    },
    async setGrid(on: boolean) {
      await expect(grid).toBeVisible();
      if (gridMode.test(await grid.getAttribute('class') ?? '') !== on) {
        // Техдолг: .js-tools-mosaic; проверен: уникален и работает; CallControlBlock. Нужен testid режима сетки.
        await view.locator('.js-tools-mosaic').filter({ visible: true }).click();
        const menu = page.getByTestId('context-menu').filter({ visible: true });
        const mode = menu.getByText(on ? 'Режим "Мозаика"' : 'Режим "Докладчик"', { exact:true });
        await expect.poll(async () => await mode.isVisible() || gridMode.test(await grid.getAttribute('class') ?? '') === on).toBe(true);
        if (await mode.isVisible()) await mode.click();
      }
      await expect.poll(async () => gridMode.test(await grid.getAttribute('class') ?? '')).toBe(on);
    },
    async mediaOn(kind: 'camera' | 'microphone') {
      const button = control(kind);
      await expect(button).toBeVisible();
      return button.evaluate((el, cls) => el.classList.contains(cls), 'conference-tools__link--' + kind);
    },
    async setMedia(kind: 'camera' | 'microphone', on: boolean) {
      const button = control(kind);
      if (await this.mediaOn(kind) !== on) await button.click();
      await expect.poll(() => this.mediaOn(kind)).toBe(on);
    },
    async end() {
      // Техдолг: .js-tools-finish-call; проверен: уникален и работает; CallControlBlock. Нужен testid кнопки выхода из конференции.
      await view.locator('.js-tools-finish-call').filter({ visible: true }).click();
      const end = page.getByText('Завершить звонок у всех участников', { exact: true }).filter({ visible: true });
      await end.click();
      await expect(view).toBeHidden();
    },
  };
}

export async function connectGroup(first: Page, second: Page, name: string) {
  for (const page of [first, second]) {
    await expect(groupTile(page, name)).toHaveAttribute('data-state', 'active');
    await expect(callModal(page).modal).toBeHidden();
    await expect(callView(page)).toBeHidden();
  }
  const start = startButton(first);
  await expect(start).toHaveAttribute('data-spika-title', /^Начать звонок(?: без модерации)?$/i);
  await first.bringToFront();
  await expect(start).toBeEnabled();
  await start.scrollIntoViewIfNeeded();
  const bounds = await start.boundingBox();
  if (!bounds) throw Error('Не найдены границы кнопки звонка в своей группе.');
  const offsets = [0.5, 0.12, 0.88, 0.32, 0.68, 0.03, 0.97];
  const blockers = new Set<string>();
  let selected: { x: number; y: number } | undefined;
  for (const y of offsets) {
    for (const x of offsets) {
      const at = { x: Math.floor(bounds.x + x*bounds.width), y: Math.floor(bounds.y + y*bounds.height) };
      await first.mouse.move(at.x, at.y);
      const hit = await start.evaluate(async (link, point) => {
        await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const target = document.elementFromPoint(point.x,point.y);
        return { onStart: !!target && link.contains(target),
          disabled: !!link.closest('[aria-disabled="true"],[disabled],[inert],.heading-tools__link--disabled'),
          tooltip: !!target?.closest('.js-tooltip-wrapper') };
      }, at);
      if (hit.onStart && !hit.disabled && !hit.tooltip) { selected = at; break; }
      blockers.add(hit.tooltip ? 'tooltip' : hit.disabled ? 'disabled' : 'other');
    }
    if (selected) break;
  }
  if (process.env.R7_W05_DIAG === '1') console.log('R7_W05_DIAG ' + JSON.stringify({ point: 'group-call-after-hover', state: { selected: !!selected, blockers: [...blockers] } }));
  expect(selected, 'После появления подсказки должна оставаться доступная точка команды вызова.').toBeDefined();
  // Pointer already lies on the verified link. Keep it stationary through down/up.
  await first.mouse.down();
  await first.mouse.up();
  if (process.env.R7_W05_DIAG === '1') await diagnostic(first, 'group-start-clicked');
  const choose = first.getByTestId('select-call-members-modal');
  const incoming = callModal(second);
  // Техдолг: .js-start-audio-call; проверен: уникален и работает; нужен testid присоединения из текущей группы.
  const join = second.getByTestId('chat-main').locator('.js-start-audio-call').filter({ visible: true });
  const state = async () => {
    if (await choose.isVisible()) return 'choose';
    if (await incoming.answer.isVisible() || await join.isVisible() || await conference(first, name).view.isVisible()) return 'direct';
    return 'pending';
  };
  // DialogHeaderView opens the picker only when the server enables SELECTIVE_CALL.
  try { await expect.poll(state, { timeout: 15_000 }).not.toBe('pending'); }
  catch (err) {
    await Promise.all([diagnostic(first, 'group-start-unresolved-p1', err), diagnostic(second, 'group-start-unresolved-p2', err)]);
    throw err;
  }
  if (await state() === 'choose') {
    await choose.getByTestId('select-call-members-reset-all').click();
    const card = choose.getByTestId('select-call-members-user').filter({
      has: first.getByTestId('participant-title').getByText(participantName(2), { exact: true }),
    });
    await card.click();
    await expect(card).toHaveAttribute('data-state', 'selected');
    const chosen = choose.getByTestId('select-call-members-user').and(first.locator('[data-state="selected"]'));
    const counter = choose.getByTestId('select-call-members-selected-count');
    const confirm = choose.getByTestId('select-call-members-confirm');
    if (process.env.R7_W05_DIAG === '1') {
      const phase = await choose.evaluate((node, peerName) => {
        const get = (id: string) => node.querySelector('[data-testid="'+id+'"]');
        const rows = [...node.querySelectorAll('[data-testid="select-call-members-user"]')];
        const count = get('select-call-members-selected-count');
        const button = get('select-call-members-confirm');
        const shape = (el: Element|null) => el ? {
          tag: ['BUTTON','DIV','P','SPAN','A'].includes(el.tagName) ? el.tagName : 'other',
          visible: el.checkVisibility(), disabled: el.matches(':disabled,[aria-disabled="true"]'),
          numbers: ((el.textContent ?? '').trim().match(/\b\d{1,3}\b/g) ?? []).map(Number),
        } : null;
        return { counter: shape(count), confirm: shape(button), roleRows: rows.map(row => ({
          peer: row.querySelector('[data-testid="participant-title"]')?.textContent?.trim() === peerName,
          selected: row.getAttribute('data-state') === 'selected', visible: row.checkVisibility(),
        })), selectedChips: node.querySelectorAll('[data-testid="chip-item"]').length };
      }, participantName(2));
      console.log('R7_W05_DIAG ' + JSON.stringify({ point: 'group-selected-phase-v3', state: phase }));
    }
    await expect(chosen).toHaveCount(1);
    // The displayed total includes the calling owner. Its wording can vary by localization.
    await expect.poll(() => counter.innerText().then(text => text.match(/\b\d+\b/g)?.map(Number))).toEqual([2]);
    await expect(confirm).toBeEnabled();
    await confirm.click();
  }
  await expect.poll(async () => await incoming.answer.isVisible() || await join.isVisible(), { timeout: 20_000 }).toBe(true);
  let joinedBy: 'answer' | 'join';
  if (await incoming.answer.isVisible()) {
    await expect(incoming.modal).toContainText(/Входящий/i);
    const groupOrCaller = incoming.modal.getByText(name, { exact: true }).or(incoming.modal.getByText(participantName(1), { exact: true }));
    await expect.poll(() => groupOrCaller.count()).toBeGreaterThan(0);
    await incoming.answer.click();
    joinedBy = 'answer';
  } else {
    await expect(groupTile(second, name)).toHaveAttribute('data-state', 'active');
    await expect(join).toHaveAttribute('data-spika-title', 'Присоединиться к звонку');
    await join.click();
    joinedBy = 'join';
  }
  let failedActor = 0;
  let failureStage: 'view' | 'connected' = 'view';
  try {
    for (const [index, page] of [first, second].entries()) {
      failedActor = index + 1;
      failureStage = 'view';
      const call = conference(page, name);
      // Firefox defers native device enumeration in a background participant window.
      await page.bringToFront();
      await expect(call.view).toBeVisible({ timeout: 30_000 });
    }
    for (const [index, page] of [first, second].entries()) {
      failedActor = index + 1;
      failureStage = 'connected';
      await expect(conference(page, name).connected).toHaveText('2', { timeout: 30_000 });
    }
  } catch (error) {
    // Keep both actors' actual state before outer cleanup closes or reloads their pages.
    await Promise.all([first, second].map(async (actor, index) => {
      for (const [tab, page] of actor.context().pages().entries()) {
        try {
          // Техдолг: #callingview; проверен: уникален и работает; нужен testid панели звонка для диагностики до очистки.
          const panels = await page.locator('#callingview').evaluateAll((nodes, group) => nodes.map(node => ({
            visible: node.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
            groupTextPresent: node.textContent?.includes(group) ?? false,
            exactGroupText: [...node.querySelectorAll('*')].some(child => child.textContent?.trim() === group),
            connected: [...node.querySelectorAll('.js-conference-participants-count')]
              .map(count => /^\d+$/.test(count.textContent?.trim() ?? '') ? Number(count.textContent?.trim()) : null),
          })), name);
          const call = conference(page, name);
          const matchedViews = await call.view.count();
          const connectedValues = await call.connected.allTextContents()
            .then(values => values.map(value => /^\d+$/.test(value.trim()) ? Number(value.trim()) : null));
          const point = `call-connection-P${index + 1}-tab${tab}`;
          await test.info().attach(point, { contentType: 'application/json',
            body: JSON.stringify({ actor: index + 1, tab, primaryPage: page === actor, joinedBy,
              failedActor, failureStage, matchedViews, connectedValues, panels }) });
          await test.info().attach(point + '-screen', { contentType: 'image/png', body: await page.screenshot({ timeout: 3000 }) });
        } catch { /* Diagnostics cannot replace the original connection failure. */ }
      }
    }));
    throw error;
  }
}
