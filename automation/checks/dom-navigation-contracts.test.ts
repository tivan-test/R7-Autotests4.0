import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { JSONReport, JSONReportSpec } from '@playwright/test/reporter';
import { coreBrowserIds } from '../runner/browsers';

const root = fileURLToPath(new URL('../..', import.meta.url));
const contract = process.env.R7_TEST_DOM_NAVIGATION === '1' ? test : test.skip;

type Profile = typeof coreBrowserIds[number];
type Rejection = { step: number; cause: readonly RegExp[] };
function specsIn(suite: { specs: JSONReportSpec[]; suites?: typeof suite[] }): JSONReportSpec[] {
  return [...suite.specs, ...(suite.suites ?? []).flatMap(specsIn)];
}

const childEnvironment = {
  HOME: process.env.HOME,
  PATH: process.env.PATH,
  TMPDIR: process.env.TMPDIR,
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
  R7_NO_DOTENV: '1',
  DEBUG: 'pw:browser',
  FORCE_COLOR: '0',
};

async function runContract(profile: Profile, variant: Variant) {
  const directory = await mkdtemp(join(tmpdir(), 'r7-dom-navigation-'));
  const command = [process.execPath, '--no-env-file', 'node_modules/@playwright/test/cli.js',
    'test', '--config', 'automation/checks/fixtures/dom-navigation.playwright.config.ts',
    `--project=${profile}`, `${variant.spec.replaceAll('.', '\\.')}\$`];
  let server: Bun.Server<undefined> | undefined;
  const documentFailures: Error[] = [];
  try {
    server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      fetch(request, server): Response {
        const url = new URL(request.url);
        if (url.origin !== server.url.origin) return new Response(null, { status: 400 });
        if (url.pathname === '/') return Response.redirect(new URL('/chats', server.url));
        if (!sections.some(section => section === url.pathname)) return new Response(null, { status: 404 });
        try {
          const content = variant.fixture(variant.name, url);
          return new Response(`<!doctype html><meta charset="utf-8">${content}`, { headers: {
            'content-type': 'text/html; charset=utf-8',
            'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
          } });
        } catch (cause) {
          const detail = cause instanceof Error ? cause.message : String(cause);
          documentFailures.push(Error(`fixture renderer failed for ${url.pathname}${url.search}: ${detail}`, { cause }));
          return new Response('Fixture renderer failed', { status: 500 });
        }
      },
    });
    const child = Bun.spawn(command, {
      cwd: root,
      env: {
        ...childEnvironment,
        R7_DOM_NAVIGATION_ORIGIN: server.url.origin,
        R7_DOM_NAVIGATION_OUTPUT: directory,
      },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [exit, stdout, stderr] = await Promise.all([
      child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
    ]);
    const label = `${profile} ${variant.spec} ${variant.name}`;
    expect(stdout.trimStart(), `${label}: Playwright exit ${exit}\n${stderr}`).toStartWith('{');
    const report = JSON.parse(stdout) as JSONReport;
    expect(report.errors, stderr).toEqual([]);
    const specs = report.suites.flatMap(specsIn);
    expect(specs, label).toHaveLength(1);
    const [spec] = specs;
    expect(spec.title, label).toStartWith(variant.spec.slice(0, 7) + ' ');
    expect(basename(spec.file), label).toBe(variant.spec);
    expect(spec.tests, label).toHaveLength(1);
    const [selected] = spec.tests;
    expect(selected.projectName, label).toBe(profile);
    expect(selected.expectedStatus, label).toBe('passed');
    expect(selected.results, label).toHaveLength(1);
    const [attempt] = selected.results;
    expect(attempt.retry, label).toBe(0);
    const workerStderr = attempt.stderr.flatMap(entry => 'text' in entry ? [entry.text] : []);
    const browserLog = [stderr, ...workerStderr].join('\n');
    const executable = browserLog.match(/<launching> (.+?)(?: --?[\w]|$)/m)?.[1];
    const pid = Number(browserLog.match(/<launched> pid=(\d+)/)?.[1]);
    expect(executable, `${label}: missing Playwright browser launch log`).toBeTruthy();
    expect(pid, `${label}: missing Playwright browser PID`).toBeGreaterThan(0);
    let browserClosed = false;
    try {
      process.kill(pid, 0);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
      browserClosed = true;
    }
    console.log(JSON.stringify({ label, command: command.slice(1), exit, executable, pid, browserClosed }));
    expect(browserClosed, `${label}: browser PID ${pid} survived Playwright CLI exit`).toBe(true);
    const steps = attempt.steps ?? [];
    const detail = `${label}: ${JSON.stringify({ status: attempt.status, steps, errors: attempt.errors })}`;
    if (documentFailures.length) {
      const message = documentFailures.map(error => error.message).join('\n');
      console.log(JSON.stringify({ label, fixtureFailure: message, playwrightResult: detail }));
      throw new AggregateError(documentFailures, `${label}: ${message}`);
    }
    if (variant.reject) {
      expect(attempt.status, detail).toBe('failed');
      expect(exit, detail).toBe(1);
      expect(attempt.errors, detail).toHaveLength(1);
      expect(steps, detail).toHaveLength(variant.reject.step);
      const failures = steps.filter(step => step.error);
      expect(failures, detail).toHaveLength(1);
      expect(failures[0].title, detail).toStartWith(`${variant.reject.step}. `);
      expect(attempt.errors[0].location?.file, detail).toEndWith(variant.spec);
      const message = failures[0].error?.message
        ?.replace(/\x1b\[[0-9;]*m/g, '')
        .replace(/\\u([\da-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
      console.log(JSON.stringify({ label, rejectionStep: failures[0].title, cause: message }));
      if (!message || !variant.reject.cause.every(cause => cause.test(message))) {
        throw Error(`${label}: unexpected Playwright rejection cause\nExpected: ${variant.reject.cause.join(', ')}\n${message ?? detail}`);
      }
    } else {
      expect(attempt.status, detail).toBe('passed');
      expect(exit, detail).toBe(0);
      expect(steps, detail).toHaveLength(variant.steps);
      expect(attempt.errors, detail).toEqual([]);
    }
  } finally {
    await server?.stop(true);
    await rm(directory, { recursive: true, force: true });
  }
}

const sections = ['/chats', '/calls', '/contacts'] as const;
const chatsInvitation = 'Выберите чат для начала общения!';
const callsInvitation = 'Выберите контакт для просмотра истории звонков';

function sidebarLinks(next: Partial<Record<typeof sections[number], string | null>> = {}) {
  const links = [
    ['/chats', 'Чаты'],
    ['/calls', 'Звонки'],
    ['/contacts', 'Контакты'],
  ] as const;
  return links.map(([route, label]) => {
    const target = next[route] === undefined ? route : next[route];
    const id = route.slice(1);
    return target === null ? '' :
      `<a data-testid="sidebar-${id}-link" data-route="${route}" href="${target || route}" ${target === '' ? 'onclick="event.preventDefault()"' : ''}>
        <span data-testid="sidebar-${id}-title">${label}</span>
      </a>`;
  }).join('');
}

function navigationFixture(variant: string, url: URL) {
  const path = url.pathname;
  const next = url.searchParams.get('next');
  const targets: Partial<Record<typeof sections[number], string | null>> = {};
  if (path === '/calls') {
    if (variant === 'missing-chats-link') targets['/chats'] = null;
    if (variant === 'inert-chats-link') targets['/chats'] = '';
    if (variant === 'query-chats-final') targets['/chats'] = '/calls?next=/chats';
    if (variant === 'missing-contacts-link') targets['/contacts'] = null;
    if (variant === 'query-contacts-final') targets['/contacts'] = '/calls?next=/contacts';
  }
  if (path === '/contacts') {
    if (variant === 'query-calls-initial') targets['/calls'] = '/contacts?next=/calls';
    if (variant === 'query-chats-initial') targets['/chats'] = '/contacts?next=/chats';
  }
  if (path === '/chats') {
    if (variant === 'inert-calls-link') targets['/calls'] = '';
    if (variant === 'query-calls-final') targets['/calls'] = '/chats?next=/calls';
    if (variant === 'query-contacts-initial') targets['/calls'] = '/chats?next=/calls';
  }
  const logo = (path === '/calls' && variant === 'inert-first-logo') ||
    (path === '/contacts' && variant === 'inert-second-logo') ?
    '<a class="header-logo" href="/" onclick="event.preventDefault()">Р7-КОМАНДА</a>' :
    '<a class="header-logo" href="/">Р7-КОМАНДА</a>';
  const content = next ?? path;
  const chats = content === '/chats' ? '<div data-testid="chats-list">Тестовый чат</div>' : '';
  const contacts = content === '/contacts' ?
    `<ul class="contacts-list--address-book" style="min-height: 20px" ${variant === 'hidden-contacts' ? 'hidden' : ''}>
      ${variant === 'empty-contacts' ? '' : '<li>Тестовый контакт</li>'}
    </ul>` : '';
  const invitation = content === '/calls' ?
    `<p ${variant === 'hidden-call-invitation' ? 'hidden' : ''}>${callsInvitation}</p>` :
    `<p>${chatsInvitation}</p>`;
  const decoy = (path === '/chats' && variant === 'chats-invitation-outside') ||
    (path === '/contacts' && variant === 'contacts-invitation-outside');
  return `<header>${logo}</header><nav id="sidebar">${sidebarLinks(targets)}</nav>
    ${chats}${contacts}<div data-testid="chat-main">${decoy ? '' : invitation}</div>${decoy ? `<aside>${invitation}</aside>` : ''}`;
}

function sidebarFixture(variant: string) {
  const outOfSidebar = variant === 'sidebar-titles-outside';
  return `<button id="sidebar-button-container">Меню</button>
    <nav id="sidebar">${sidebarLinks()}</nav><aside id="outside"></aside>
    <script>
      const sidebar = document.querySelector('#sidebar');
      let clicks = 0;
      document.querySelector('#sidebar-button-container').onclick = () => {
        clicks++;
        if (${variant === 'sidebar-inert-close'} && clicks === 1) return;
        if (${variant === 'sidebar-inert-reopen'} && clicks === 2) return;
        sidebar.hidden = !sidebar.hidden;
        if (${outOfSidebar} && clicks === 2) {
          document.querySelector('#outside').append(...sidebar.children);
          sidebar.textContent = 'Боковое меню';
        }
      };
    </script>`;
}

function searchFixture(variant: string) {
  return `<input data-testid="users-search-input" placeholder="Поиск"
    ${variant === 'search-readonly' ? 'readonly' : ''}
    ${variant === 'search-restores-text' ? `oninput="if (!this.value) this.value = 'TEST_поиск'"` : ''}>`;
}

function dialerFixture(variant: string) {
  const buttonClass = variant === 'dialer-static-digits' ? '' : 'class="js-dialer-button dialer-inside"';
  const labels = Array.from({ length: 10 }, (_, digit) =>
    `<span ${variant === 'dialer-hidden-digit' && digit === 0 ? 'hidden' : ''}>${digit}</span>`);
  const digits = variant === 'dialer-shared-control' ? `<li ${buttonClass}>${labels.join('')}</li>` :
    labels.map(label => `<li ${buttonClass}>${label}</li>`).join('');
  const disabled = variant === 'dialer-disabled-control';
  return `<style>.dialer-wrapper li { min-height: 20px; }</style>
    <header><input aria-label="Поиск" placeholder="Поиск">
    <a href="#" class="js-dialer ${disabled ? 'header-dialer__button--disabled' : ''}"
      ${variant === 'dialer-hidden-control' ? 'hidden' : ''}>Клавиатура</a></header>
    <div class="dialer-wrapper" ${variant === 'dialer-preopened' ? '' : 'hidden'}>
      <p>Введите номер телефона</p><ul>
        ${digits}<li class="js-dialer-button dialer-inside">*</li><li class="js-dialer-button dialer-inside">#</li>
      </ul>
    </div>
    <script>
      document.querySelector('.js-dialer').onclick = event => {
        event.preventDefault();
        if (${!disabled && variant !== 'dialer-inert-open' && variant !== 'dialer-preopened'}) {
          document.querySelector('.dialer-wrapper').hidden = false;
        }
      };
    </script>`;
}

function groupFixture(variant: string) {
  const decoyCancel = variant === 'group-cancel-outside';
  return `<header><button id="create">СОЗДАТЬ</button></header>
    <div class="popup popup--group-settings" ${variant === 'group-preopened' ? '' : 'hidden'}>
      <h2>Создание группы</h2><input data-testid="create-group-name-input" placeholder="Название группы">
      ${decoyCancel ? '' : '<button id="cancel">ОТМЕНИТЬ</button>'}
    </div>
    ${decoyCancel ? '<aside><button id="cancel">ОТМЕНИТЬ</button></aside>' : ''}
    <script>
      const popup = document.querySelector('.popup--group-settings');
      document.querySelector('#create').onclick = () => {
        if (${variant !== 'group-inert-open' && variant !== 'group-preopened'}) popup.hidden = false;
      };
      document.querySelector('#cancel').onclick = () => {
        if (${variant === 'group-class-removed'}) popup.classList.remove('popup--group-settings');
        else if (${variant !== 'group-inert-cancel'}) popup.remove();
      };
    </script>`;
}

function applicationsFixture(variant: string) {
  const items = '<div>Диск</div><div>Календарь</div><div>Почта</div>';
  const decoy = variant === 'applications-items-outside';
  return `<style>
      header { display: flex; justify-content: flex-end; gap: 12px; }
      .context-menu__box { position: fixed; inset: 0; background: rgb(0 0 0 / 10%); }
      .context-menu__box section { position: absolute; top: 60px; right: 24px; background: white; }
    </style>
    <header><button class="js-disk-menu">Приложения</button><span>Аватар</span></header>
    <div class="context-menu__box" hidden><section>${decoy ? 'Меню' : items}</section></div>
    ${decoy ? `<aside>${items}</aside>` : ''}
    <script>
      const overlay = document.querySelector('.context-menu__box');
      document.querySelector('.js-disk-menu').onclick = () => {
        if (${variant !== 'applications-inert-open'}) overlay.hidden = false;
      };
      overlay.onclick = event => {
        if (event.target === overlay && ${variant !== 'applications-inert-close'}) overlay.hidden = true;
      };
    </script>`;
}

type Fixture = (variant: string, url: URL) => string;

type Variant = { spec: string; fixture: Fixture; steps: number; name: string; reject?: Rejection };

function variants(
  spec: string, fixture: Fixture, steps: number,
  negatives: Record<string, Rejection>,
): Variant[] {
  return [{ spec, fixture, steps, name: 'working-controls' }, ...Object.entries(negatives).map(([name, reject]) =>
    ({ spec, fixture, steps, name, reject }))];
}

const exactURL = (step: number, wrongPath: RegExp): Rejection => ({
  step, cause: [
    /^Error: expect\(page\)\.toHaveURL\(expected\) failed$/m,
    new RegExp(`^Received(?: string)?:[ \\t]+"http://127[.]0[.]0[.]1:\\d+${wrongPath.source}"$`, 'm'),
  ],
});

function line(prefix: string, value: string): RegExp {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${prefix}:[ \\t]+${escaped}$`, 'm');
}

function locatorFailure(step: number, assert: string, locator: string, ...details: RegExp[]): Rejection {
  return { step, cause: [line('Error', assert), line('Locator', locator), ...details] };
}

function visibility(step: number, locator: string, received: 'hidden' | 'visible' | 'missing'): Rejection {
  const expected = received === 'visible' ? 'hidden' : 'visible';
  const assert = expected === 'hidden' ? 'toBeHidden' : 'toBeVisible';
  const state = received === 'missing' ? line('Error', 'element(s) not found') : line('Received', received);
  return locatorFailure(step, `expect(locator).${assert}() failed`, locator, line('Expected', expected), state);
}

const chatPrompt = "getByTestId('chat-main').getByText('Выберите чат для начала общения!', { exact: true })";
const addressBook = "locator('.contacts-list--address-book')";
const sidebar = "locator('#sidebar')";
const dialerPanel = "locator('.dialer-wrapper')";
const dialerTrigger = "locator('.js-dialer')";
const groupPopup = "locator('.popup--group-settings')";
const applicationsMenu = "locator('.context-menu__box')";
const digitButton = (digit: number) => `${dialerPanel}.locator('li.js-dialer-button').filter({ has: getByText('${digit}', { exact: true }) })`;
const distinctDigitButtons = Array.from({ length: 10 }, (_, digit) => digitButton(digit))
  .reduce((matched, button) => `${matched}.or(${button})`);

const cases = [
  ...variants('SM-0001-chats-section.spec.ts', navigationFixture, 2, {
    'missing-chats-link': locatorFailure(2, 'expect(locator).toHaveCount(expected) failed',
      "getByTestId('sidebar-chats-link')", line('Expected', '1'), line('Received', '0')),
    'inert-chats-link': exactURL(2, /\/calls/),
    'query-chats-final': exactURL(2, /\/calls\?next=\/chats/),
    'query-calls-initial': exactURL(1, /\/contacts\?next=\/calls/),
    'chats-invitation-outside': visibility(2, chatPrompt, 'missing'),
  }),
  ...variants('SM-0002-calls-section.spec.ts', navigationFixture, 2, {
    'inert-calls-link': exactURL(2, /\/chats/),
    'hidden-call-invitation': visibility(2, "getByText('Выберите контакт для просмотра истории звонков', { exact: true })", 'hidden'),
    'query-chats-initial': exactURL(1, /\/contacts\?next=\/chats/),
    'query-calls-final': exactURL(2, /\/chats\?next=\/calls/),
  }),
  ...variants('SM-0003-contacts-section.spec.ts', navigationFixture, 2, {
    'missing-contacts-link': { step: 2, cause: [
      /^TimeoutError: click: Timeout \d+ms exceeded\.$/m,
      /^  - waiting for getByTestId\('sidebar-contacts-link'\)$/m,
    ] },
    'empty-contacts': locatorFailure(2, 'expect(locator).not.toHaveCount(expected) failed',
      `${addressBook}.getByRole('listitem')`, line('Expected', 'not 0'), line('Received', '0')),
    'hidden-contacts': visibility(2, addressBook, 'hidden'),
    'query-contacts-initial': exactURL(1, /\/chats\?next=\/calls/),
    'query-contacts-final': exactURL(2, /\/calls\?next=\/contacts/),
    'contacts-invitation-outside': visibility(2, chatPrompt, 'missing'),
  }),
  ...variants('SM-0004-sidebar-toggle.spec.ts', sidebarFixture, 2, {
    'sidebar-inert-close': visibility(1, sidebar, 'visible'),
    'sidebar-inert-reopen': visibility(2, sidebar, 'hidden'),
    'sidebar-titles-outside': visibility(2, `${sidebar}.getByTestId('sidebar-chats-title')`, 'missing'),
  }),
  ...variants('SM-0005-logo-navigation.spec.ts', navigationFixture, 4, {
    'inert-first-logo': exactURL(2, /\/calls/),
    'inert-second-logo': exactURL(4, /\/contacts/),
  }),
  ...variants('SM-0006-search-input.spec.ts', searchFixture, 3, {
    'search-readonly': { step: 2, cause: [
      /^TimeoutError: fill: Timeout \d+ms exceeded\.$/m,
      /^  - waiting for getByTestId\('users-search-input'\)$/m,
      /^[ \t]*- element is not editable$/m,
    ] },
    'search-restores-text': locatorFailure(3, 'expect(locator).toHaveValue(expected) failed',
      "getByTestId('users-search-input')", line('Expected', '""'), line('Received', '"TEST_поиск"')),
  }),
  ...variants('SM-0007-dialer-panel.spec.ts', dialerFixture, 1, {
    'dialer-hidden-control': visibility(1, dialerTrigger, 'hidden'),
    'dialer-inert-open': visibility(1, dialerPanel, 'hidden'),
    'dialer-static-digits': visibility(1, digitButton(0), 'missing'),
    'dialer-shared-control': locatorFailure(1, 'expect(locator).toHaveCount(expected) failed',
      distinctDigitButtons, line('Expected', '10'), line('Received', '1')),
    'dialer-disabled-control': locatorFailure(1, 'expect(locator).not.toHaveClass(expected) failed', dialerTrigger,
      line('Expected pattern', 'not /header-dialer__button--disabled/'),
      line('Received string', '"js-dialer header-dialer__button--disabled"')),
    'dialer-hidden-digit': visibility(1, `${digitButton(0)}.getByText('0', { exact: true })`, 'hidden'),
    'dialer-preopened': visibility(1, dialerPanel, 'visible'),
  }),
  ...variants('SM-0008-group-creation-window.spec.ts', groupFixture, 2, {
    'group-inert-open': visibility(1, groupPopup, 'hidden'),
    'group-inert-cancel': visibility(2, groupPopup, 'visible'),
    'group-class-removed': { step: 2, cause: [
      line('Error', 'Открытое окно «Создание группы» скрыто'), line('Expected', 'false'), line('Received', 'true'),
    ] },
    'group-cancel-outside': visibility(2, `${groupPopup}.getByRole('button', { name: /^отменить$/i })`, 'missing'),
    'group-preopened': visibility(1, groupPopup, 'visible'),
  }),
  ...variants('SM-0009-applications-menu.spec.ts', applicationsFixture, 2, {
    'applications-inert-open': visibility(1, applicationsMenu, 'hidden'),
    'applications-inert-close': visibility(2, applicationsMenu, 'visible'),
    'applications-items-outside': visibility(1, `${applicationsMenu}.getByText('Диск', { exact: true })`, 'missing'),
  }),
];

const wrongLocator = (locator: string) =>
  new RegExp(`unexpected Playwright rejection cause[\\s\\S]*${line('Locator', locator).source}`, 'm');

const harnessControls: { name: string; sameSpecAs: string; fixture: Fixture; error: RegExp }[] = [
  { name: 'wrong-sidebar-cause', sameSpecAs: 'sidebar-inert-reopen',
    fixture: () => sidebarFixture('sidebar-titles-outside'),
    error: wrongLocator(`${sidebar}.getByTestId('sidebar-chats-title')`) },
  { name: 'wrong-dialer-cause', sameSpecAs: 'dialer-inert-open',
    fixture: () => dialerFixture('dialer-static-digits'), error: wrongLocator(digitButton(0)) },
  { name: 'wrong-group-cause', sameSpecAs: 'group-inert-open',
    fixture: () => groupFixture('working-controls').replace('<h2>Создание группы</h2>', ''),
    error: wrongLocator(`${groupPopup}.getByText('Создание группы', { exact: true })`) },
  { name: 'fixture-renderer-error', sameSpecAs: 'missing-contacts-link', fixture: (_variant, url) => {
    if (url.pathname === '/calls') throw Error('intentional document failure');
    return navigationFixture('missing-contacts-link', url);
  }, error: /fixture renderer failed for \/calls: intentional document failure/ },
];

for (const profile of coreBrowserIds) {
  for (const variant of cases) {
    contract(`${profile} ${variant.spec.slice(0, 7)} ${variant.name}`, () => runContract(profile, variant), 40_000);
  }
  for (const { name, sameSpecAs, fixture, error } of harnessControls) {
    const target = cases.find(variant => variant.name === sameSpecAs);
    if (!target?.reject) throw Error(`Missing reference rejection for ${name}`);
    contract(`${profile} harness ${name}`, async () => {
      await expect(runContract(profile, { ...target, name, fixture })).rejects.toThrow(error);
    }, 40_000);
  }
}
