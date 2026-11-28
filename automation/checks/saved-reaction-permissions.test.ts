import { afterAll, beforeAll, expect, test } from 'bun:test';
import { rejects } from 'node:assert/strict';
import { chromium, type Browser, type Page } from '@playwright/test';
import { assertSavedReactionPermissions } from '../../tests/web-pc/fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

const name = 'TEST_Сохранённые_реакции';

async function withSettings(chatChecked: boolean, callChecked: boolean, check: (page: Page) => Promise<void>,
  parentCanClose = true) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const url = 'https://reaction-settings.invalid/chats';
    await page.route(url, route => route.fulfill({ contentType: 'text/html; charset=UTF-8', body: `
      <div data-testid="chats-list">
        <button data-testid="chat-item" data-state="active"><span data-testid="chat-name">${name}</span></button>
      </div>
      <main data-testid="chat-main">
        <div data-testid="chat-keyboard-input" contenteditable></div>
        <button class="js-info-panel-switch" onclick="document.getElementById('info').hidden=false">Сведения</button>
      </main>
      <aside data-testid="chat-info-panel" id="info" hidden>
        <div data-testid="chat-info-panel-room-info">${name}</div>
        <span>Вы создатель этой группы</span>
        <button data-testid="action-button-open-room-settings" onclick="document.getElementById('settings').hidden=false">Настройки группы</button>
        <button data-testid="action-button-close-info-panel" onclick="this.parentElement.hidden=true">Закрыть</button>
      </aside>
      <section class="popup--group-settings" id="settings" hidden>
        <p id="settings-title">Редактирование группы</p>
        <div id="settings-main">
          <input data-testid="create-group-name-input" value="${name}">
          <button onclick="showPermissions(true)">Разрешения</button>
        </div>
        <div id="permissions" hidden>
          <label><input type="checkbox" ${chatChecked ? 'checked' : ''}>Реакции</label>
          <label><input type="checkbox" ${callChecked ? 'checked' : ''}>Реакции в звонке</label>
        </div>
        <button onclick="if (document.getElementById('settings-main').hidden) showPermissions(false);
          else if (${parentCanClose}) this.parentElement.hidden=true">Отменить</button>
        <button onclick="this.parentElement.dataset.saved='true'; this.parentElement.hidden=true">Сохранить</button>
      </section>
      <script>
        function showPermissions(open) {
          document.getElementById('settings-main').hidden = open;
          document.getElementById('permissions').hidden = !open;
          document.getElementById('settings-title').textContent = open ? 'Разрешения' : 'Редактирование группы';
        }
      </script>
    ` }));
    await page.goto(url);
    await check(page);
  } finally { await context.close(); }
}

test.each([
  ['chat enabled and call disabled', true, false],
  ['chat disabled and call enabled', false, true],
] as const)('saved reaction permissions are read and both settings screens close without editing with %s', (_description, chatChecked, callChecked) =>
  withSettings(chatChecked, callChecked, async page => {
    await page.locator('#permissions input').evaluateAll(inputs => {
      for (const input of inputs as HTMLInputElement[]) input.checked = !input.checked;
    });
    await assertSavedReactionPermissions(page, name, chatChecked);
    expect(await page.locator('#settings').isVisible()).toBe(false);
    expect(await page.locator('#settings').getAttribute('data-saved')).toBeNull();
    expect(await page.getByTestId('chat-info-panel').isVisible()).toBe(false);
    expect(await page.getByTestId('chat-item').getAttribute('data-state')).toBe('active');
  }), 60_000);

test('an incorrect saved call permission is rejected even when the chat permission matches', () => withSettings(true, true, async page => {
  await rejects(() => assertSavedReactionPermissions(page, name, true), /«Реакции в звонке»/);
}), 60_000);

test('an incorrect saved chat permission is rejected even when the call permission matches', () => withSettings(false, false, async page => {
  await rejects(() => assertSavedReactionPermissions(page, name, true), /«Реакции»/);
}), 60_000);

test('returning from Permissions does not count as closing the settings dialog', () => withSettings(true, false, async page => {
  await rejects(() => assertSavedReactionPermissions(page, name, true), /toBeHidden/);
  expect(await page.getByText('Редактирование группы', { exact: true }).isVisible()).toBe(true);
  expect(await page.locator('#settings').getAttribute('data-saved')).toBeNull();
}, false), 60_000);
