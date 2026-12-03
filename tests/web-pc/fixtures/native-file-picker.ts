import { chromium, firefox, webkit, expect, type Browser, type BrowserContext, type BrowserServer, type ElementHandle, type Locator, type Page, type TestInfo } from '@playwright/test';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { inspect, promisify } from 'node:util';
import { BEFORE_CLEANUP_SCREENSHOT, CLEANUP_FAILURE } from '../../../automation/runner/test-cleanup';
import { beginNativeBrowserObservation, bindNativeBrowser, localBrowserProcess, observeNativeLaunch } from '../../../automation/runner/attempt-browser-evidence';
import { observeAttemptBrowser } from '../../../automation/runner/browser-environment';
import { browserProfile, requireYandexExecutable, verifiedYandexExecutableKey, type BrowserId } from '../../../automation/runner/browsers';
import { redact } from '../../../automation/runner/env';
import { gtkController } from './group-details/gtk-avatar-controller';

const command = promisify(execFile);
const persistentPages = new WeakMap<Browser, { context: BrowserContext; page: Page; borrowed: boolean }>();
export type NativeAction = (name: 'visible' | 'folder' | 'first' | 'last' | 'open' | 'cancel' | 'dismiss') => Promise<string>;

export type NativePickerOptions = {
  source?: Page;
  baseURL?: string;
  browserId: BrowserId;
  testInfo?: Pick<TestInfo, 'attach' | 'attachments'>;
};

type CleanupStep = readonly [label: string, run: (bodyFailed: boolean) => unknown];

async function reportCleanupFailure(testInfo: NativePickerOptions['testInfo'],
  label: string, error: unknown, only: boolean) {
  let message = `${label}: не удалось прочитать сообщение`;
  try {
    const raw = error instanceof Error && error.message
      ? error.message
      : inspect(error, { depth: 1, customInspect: false, maxStringLength: 400 });
    message = redact(`${label}: ${raw}`).slice(0, 2_000);
    if (testInfo) {
      await testInfo.attach(CLEANUP_FAILURE, { body: JSON.stringify({ message, only }), contentType: 'application/json' });
      return;
    }
  } catch { /* The warning below also covers an attachment failure. */ }
  try { console.warn(`Ошибка очистки (детали не прикреплены к результату Playwright): ${message}`); }
  catch { /* A diagnostic sink must not change the failure or stop later reports. */ }
}

export async function withNativeCleanup<T>({ testInfo, cleanup }: {
  testInfo?: NativePickerOptions['testInfo'];
  cleanup: readonly CleanupStep[];
}, body: () => T | Promise<T>): Promise<T> {
  let bodyFailed = false;
  try {
    return await body();
  } catch (error) {
    bodyFailed = true;
    throw error;
  } finally {
    const failures: { label: string; error: unknown }[] = [];
    for (const [label, run] of cleanup) {
      try { await run(bodyFailed); }
      catch (error) { failures.push({ label, error }); }
    }
    for (const { label, error } of failures) await reportCleanupFailure(testInfo, label, error, !bodyFailed);
    if (!bodyFailed && failures.length) throw failures[0].error;
  }
}

async function bounded<T>(work: Promise<T>, millis: number, reason: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error(reason)), millis);
    })]);
  } finally { clearTimeout(timer); }
}

export async function withNativeFileBrowser(browserId: BrowserId,
  body: (browser: Browser, native: NativeAction, files: string) => Promise<void>, source?: Page,
  testInfo?: NativePickerOptions['testInfo'], baseURL?: string) {
  const observation = beginNativeBrowserObservation();
  if (process.platform !== 'linux') throw Error(`Нативный выбор файла (${browserId}) требует Linux Runner с GTK/X11.`);
  const profile = browserProfile(browserId, {
    R7_YANDEX_EXECUTABLE: browserId === 'yandex'
      ? requireYandexExecutable(process.env[verifiedYandexExecutableKey])
      : undefined,
  });
  const dir = await mkdtemp(join(tmpdir(), 'r7-native-picker-'));
  const files = join(dir, 'files');
  const env: Record<string, string> = {
    HOME: join(dir, 'home'), TMPDIR: dir, XDG_CONFIG_HOME: join(dir, 'config'), XDG_CACHE_HOME: join(dir, 'cache'),
    XDG_DATA_HOME: join(dir, 'data'), PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8',
    GTK_THEME: 'Adwaita', GDK_BACKEND: 'x11', NO_AT_BRIDGE: '1', GTK_A11Y: 'none', GDK_SCALE: '1', GDK_DPI_SCALE: '1',
  };
  // Worker teardown closes the original page even when the independent headed page is waiting on GTK.
  const abort = new AbortController();
  const sourceClosed = () => abort.abort(Error('Исходная страница закрыта во время нативного выбора файла.'));
  const interrupted = new Promise<never>((_, reject) => {
    abort.signal.addEventListener('abort', () => reject(abort.signal.reason), { once: true });
  });
  void interrupted.catch(() => {}); // A pre-closed source can abort before the first awaited stage.
  const setupMillis = 30_000;
  const setupDeadline = setTimeout(() => abort.abort(Error('Истекло время подготовки нативного браузера.')), setupMillis);
  let serverBrowser: Pick<BrowserServer, 'close' | 'kill'> | undefined;
  let persistentBrowser: Browser | undefined;
  let stop: (() => Promise<void>) | undefined;
  let aborted = false;
  return withNativeCleanup({ testInfo, cleanup: [
    ['Снять наблюдение за исходной страницей', () => {
      clearTimeout(setupDeadline);
      try { source?.off('close', sourceClosed); }
      finally { aborted = abort.signal.aborted; }
    }],
    // On abort, release Xvfb/DBus even when a launch or connection has not returned.
    ['Остановить Xvfb/DBus', () => aborted ? stop?.() : undefined],
    ['Завершить нативный браузер', async () => {
      if (persistentBrowser) persistentPages.delete(persistentBrowser);
      if (!serverBrowser) return;
      if (aborted) await serverBrowser.kill();
      else {
        try { await bounded(serverBrowser.close(), 5_000, 'Browser shutdown'); }
        catch { await serverBrowser.kill(); }
      }
    }],
    ['Остановить Xvfb/DBus', () => !aborted ? stop?.() : undefined],
    ['Удалить временное окружение нативного браузера', () => rm(dir, { recursive: true, force: true })],
  ] }, run);

  async function run() {
    source?.on('close', sourceClosed);
    if (source?.isClosed()) sourceClosed();
    abort.signal.throwIfAborted();
    const gtkConfig = join(env.XDG_CONFIG_HOME, 'gtk-3.0');
    await Promise.all([mkdir(env.HOME), mkdir(files), mkdir(gtkConfig, { recursive: true })]);
    // The first GTK bookmark opens precisely the two calibration files, even when Firefox creates ~/Downloads.
    await writeFile(join(gtkConfig, 'bookmarks'), pathToFileURL(files).href + ' R7 picker samples\n');
    const gtk4Config = join(env.XDG_CONFIG_HOME, 'gtk-4.0');
    await mkdir(gtk4Config, { recursive: true });
    await writeFile(join(gtk4Config, 'settings.ini'), '[Settings]\ngtk-enable-animations=false\n');
    abort.signal.throwIfAborted();
    const server = spawn('xvfb-run', ['-a', '-s', '-screen 0 1280x960x24 -nolisten tcp', 'dbus-run-session', '--', 'sh', '-c',
      'printf "%s|%s|%s\\n" "$DISPLAY" "$XAUTHORITY" "$DBUS_SESSION_BUS_ADDRESS"; cat >/dev/null'],
    { env, detached: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const closed = once(server, 'close');
    void closed.catch(() => {});
    stop = async () => {
      server.stdin.end();
      const group = server.pid;
      if (!group) { await closed; return; }
      // xvfb-run can exit before Xvfb finishes. Wait for the detached process group,
      // including the real X server, before releasing its private directory.
      for (const signal of [undefined, 'SIGTERM', 'SIGKILL'] as const) {
        const until = performance.now() + 2500;
        try {
          if (signal) process.kill(-group, signal);
          while (performance.now() < until) {
            process.kill(-group, 0);
            await delay(25);
          }
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
          await bounded(closed, 2500, 'Private Xvfb wrapper did not exit.');
          return;
        }
      }
      throw Error('Private Xvfb process group did not exit.');
    };
    const lines = createInterface({ input: server.stdout });
    const line = await withNativeCleanup({ testInfo, cleanup: [['Закрыть поток готовности Xvfb', () => lines.close()]] }, () =>
      bounded(Promise.race([once(lines, 'line').then(([value]) => value), interrupted, closed.then(() => {
        throw Error('Не удалось открыть отдельный Xvfb.');
      })]), 8000, 'Private Xvfb setup timed out.'));
    abort.signal.throwIfAborted();
    const [display, auth, bus] = String(line).split('|');
    if (!/^:\d+$/.test(display) || !auth || !bus) throw Error('Не получено изолированное окружение GTK.');
    Object.assign(env, { DISPLAY: display, XAUTHORITY: auth, DBUS_SESSION_BUS_ADDRESS: bus, R7_NATIVE_DISPLAY: display });
    const engine = { chromium, firefox, webkit }[profile.engine];
    let browser: Browser;
    let pid: number;
    if (profile.engine === 'webkit') {
      // MiniBrowser's initial persistent tab can open GTK; newPage is automation-controlled.
      // Explicit undefined stops Playwright Test injecting locale and replacing that initial tab.
      const options = { timeout: setupMillis, headless: false, env, baseURL,
        locale: undefined, storageState: undefined };
      const profileDir = join(dir, 'profile');
      const launch = observeNativeLaunch(observation, profileDir, () => webkit.launchPersistentContext(profileDir, options))
        .then(async context => {
          const launchedBrowser = context.browser();
          const process = launchedBrowser && localBrowserProcess(launchedBrowser);
          const handle = { close: () => context.close(), kill: () => process ? process.kill() : context.close() };
          if (abort.signal.aborted) {
            return withNativeCleanup({ testInfo, cleanup: [
              ['Завершить WebKit, запустившийся после отмены', handle.kill],
              ['Удалить временное окружение позднего WebKit', () => rm(dir, { recursive: true, force: true })],
            ] }, () => { throw abort.signal.reason; });
          }
          serverBrowser = handle;
          if (!launchedBrowser || !process) throw Error('Не подтверждён локальный процесс нативного WebKit.');
          persistentBrowser = launchedBrowser;
          const page = context.pages()[0];
          if (!page) throw Error('Не найдена начальная вкладка нативного WebKit.');
          persistentPages.set(launchedBrowser, { context, page, borrowed: false });
          const observed = await observeAttemptBrowser(profile, 'native-picker', launchedBrowser.version(), process.process);
          if (!observed || !('browserPid' in observed)) throw Error('Не подтверждён владелец системного окна WebKit.');
          return { browser: launchedBrowser, pid: observed.browserPid };
        });
      ({ browser, pid } = await Promise.race([launch, interrupted]));
    } else {
      const launch = engine.launchServer({
        timeout: setupMillis, headless: false, env, channel: profile.channel, executablePath: profile.executablePath,
        args: profile.engine === 'chromium' ? ['--lang=en-US', '--disable-dev-shm-usage'] : [],
      }).then(async server => {
        // launchServer has no AbortSignal. A handle delivered after cancellation still belongs to this attempt.
        if (abort.signal.aborted) {
          return withNativeCleanup({ testInfo, cleanup: [
            ['Завершить браузер, запустившийся после отмены', () => server.kill()],
            ['Удалить временное окружение позднего браузера', () => rm(dir, { recursive: true, force: true })],
          ] }, () => { throw abort.signal.reason; });
        }
        serverBrowser = server;
        return server;
      });
      const launched = await Promise.race([launch, interrupted]);
      abort.signal.throwIfAborted();
      const launchedPid = launched.process().pid;
      if (!launchedPid) throw Error('Не определён процесс браузера для проверки GTK.');
      pid = launchedPid;
      browser = await Promise.race([engine.connect(launched.wsEndpoint(), { timeout: setupMillis }), interrupted]);
      bindNativeBrowser(observation, browser, launched);
    }
    abort.signal.throwIfAborted();
    clearTimeout(setupDeadline);
    const nativeEnv = { ...env, R7_NATIVE_OWNER: String(pid), R7_NATIVE_GTK: profile.engine === 'webkit' ? '4' : '3' };
    const native: NativeAction = async name => {
      try {
        const result = await command('python3', ['-c', gtkController, name], {
          env: nativeEnv, signal: abort.signal, timeout: 11_000, maxBuffer: 4096,
        });
        return result.stdout.trim();
      } catch {
        throw Error(`GTK (${browserId}): не удалось подтвердить действие ${name} в системном окне выбора файла.`);
      }
    };
    abort.signal.throwIfAborted();
    await Promise.race([body(browser, native, files), interrupted]);
  }
}

async function captureBeforeCleanup(getPage: () => Page | undefined, testInfo?: NativePickerOptions['testInfo']) {
  if (!testInfo) return;
  try {
    if (testInfo.attachments.some(({ name }) => name === BEFORE_CLEANUP_SCREENSHOT)) return;
    const page = getPage();
    if (!page) return;
    // A fresh headed page can have no capture surface until the first frame has been painted.
    await bounded(page.evaluate(() => new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    })), 1_000, 'Страница не успела отрисоваться перед снимком.');
    const screenshot = await page.screenshot({ timeout: 3_000 });
    await testInfo.attach(BEFORE_CLEANUP_SCREENSHOT, { body: screenshot, contentType: 'image/png' });
  } catch {
    console.warn('Диагностика: не удалось сохранить PNG страницы с нативным выбором файла.');
  }
}

export async function withNativePage(browser: Browser, { source, baseURL, testInfo }: NativePickerOptions,
  body: (page: Page) => Promise<void>) {
  const persistent = persistentPages.get(browser);
  if (persistent?.borrowed) throw Error('Начальная вкладка нативного браузера уже используется.');
  const context = persistent?.context ?? await browser.newContext({ storageState: await source?.context().storageState(), baseURL, locale: 'ru-RU' });
  if (persistent) persistent.borrowed = true;
  let page: Page | undefined;
  await withNativeCleanup({ testInfo, cleanup: [
    ['Снять страницу перед закрытием контекста', failed => failed && captureBeforeCleanup(() => page, testInfo)],
    ['Закрыть контекст нативной страницы', () => persistent ? persistent.page.goto('about:blank', { timeout: 3000 }) : context.close()],
    ['Освободить начальную вкладку', () => { if (persistent) persistent.borrowed = false; }],
  ] }, async () => {
    page = persistent?.page ?? await context.newPage();
    if (persistent) {
      await page.goto('about:blank');
      await context.setStorageState(await source?.context().storageState() ?? { cookies: [], origins: [] });
    }
    await body(page);
  });
}

export async function withNativeFilePicker(options: NativePickerOptions,
  body: (page: Page, picker: ReturnType<typeof nativePicker>) => Promise<void>) {
  await withNativeFileBrowser(options.browserId, (browser, native) =>
    withNativePage(browser, options, page => body(page, nativePicker(native, options.testInfo))), options.source, options.testInfo, options.baseURL);
}

type Trigger = Locator | { trigger: Locator; input: Locator };

function watchActivation(trigger: Locator, expected?: ElementHandle<HTMLElement | SVGElement>) {
  return trigger.evaluateHandle(
    (command, expected) => {
      // menuOptionIn locates the exact text inside one actionable attachment menu item.
      const menuItem = command.closest('[data-testid="context-menu-item"]');
      const proto = HTMLInputElement.prototype;
      const { click, showPicker } = proto;
      const events: { kind: string; trusted: boolean; files: number }[] = [];
      let active: HTMLInputElement | undefined;
      let fileClick: Event | undefined;
      let ambiguous = false;
      const record = (event: Event) => {
        events.push({ kind: event.type, trusted: event.isTrusted, files: active?.files?.length ?? -1 });
      };
      const observe = (field: EventTarget | null) => {
        if (!(field instanceof HTMLInputElement) || field.type !== 'file') return;
        if ((expected && field !== expected) || (active && active !== field)) ambiguous = true;
        if (active) return;
        active = field;
        for (const kind of ['cancel', 'input', 'change']) field.addEventListener(kind, record);
      };
      const rememberFileClick = (event: Event) => {
        if (event.target !== active || !(event instanceof MouseEvent) || !event.cancelable) return;
        if (fileClick && fileClick !== event) ambiguous = true;
        fileClick = event;
      };
      // Trusted default activation reaches capture for a file control or its associated label.
      let labelControl: HTMLElement | null = null;
      let commandEvent: Event | undefined;
      let delegatedEvent: Event | undefined;
      const capture = (event: Event) => {
        if (!event.isTrusted) return;
        const path = event.composedPath();
        if (path.includes(command)) {
          commandEvent = event;
          // Hover may replace React props after watcher setup. Enroll the handler of this actual click.
          try { observeDelegatedCommand(); } catch { ambiguous = true; }
          const label = path.find((node): node is HTMLLabelElement => node instanceof HTMLLabelElement &&
            (command.contains(node) || node.contains(command)));
          labelControl = label?.control ?? null;
        }
        if (event.target === command || event.target === labelControl) {
          observe(event.target);
          rememberFileClick(event);
        }
      };
      const fromCommand = () => {
        const cause = window.event;
        return cause?.isTrusted && cause.type === 'click' && cause.composedPath().includes(command) &&
          (cause.currentTarget === command || (menuItem !== null && cause.currentTarget === menuItem) ||
            (cause === commandEvent && cause === delegatedEvent));
      };
      function observedClick(this: HTMLInputElement) {
        if (this.type !== 'file') return click.call(this);
        if (!fromCommand()) {
          ambiguous = true;
          return click.call(this);
        }
        observe(this);
        // A detached field's actual click never reaches document capture.
        this.addEventListener('click', rememberFileClick, true);
        try { return click.call(this); }
        finally { this.removeEventListener('click', rememberFileClick, true); }
      }
      function observedShowPicker(this: HTMLInputElement) {
        const unrelated = this.type === 'file' && !fromCommand();
        const result = showPicker.call(this);
        if (unrelated) ambiguous = true;
        return result;
      }
      const restore: (() => void)[] = [];
      function observeDelegatedCommand() {
        // R7's attachment menu delegates React events from an anchor inside the exact menu item.
        // Observe that anchor's handler, not arbitrary callbacks on the delegation root/document.
        const anchor = command.closest('a');
        if (menuItem && anchor?.parentElement === menuItem) {
          const slots = Object.getOwnPropertyNames(anchor).filter(key => key.startsWith('__reactProps$'));
          const slot = slots.length === 1 ? slots[0] : undefined;
          const descriptor = slot ? Object.getOwnPropertyDescriptor(anchor, slot) : undefined;
          const props = descriptor && 'value' in descriptor ? descriptor.value : undefined;
          const clickDescriptor = props && Object.getOwnPropertyDescriptor(props, 'onClick');
          const handler = clickDescriptor?.value;
          if (slot && descriptor?.writable && typeof handler === 'function') {
            const onClick = function(this: unknown, ...args: unknown[]) {
              const event = args[0] as { currentTarget?: EventTarget; nativeEvent?: Event } | undefined;
              const previous = delegatedEvent;
              delegatedEvent = event?.currentTarget === anchor && event.nativeEvent === commandEvent &&
                commandEvent?.isTrusted && window.event === commandEvent ? commandEvent : undefined;
              try { return Reflect.apply(handler, this, args); }
              finally { delegatedEvent = previous; }
            };
            // React development props may be frozen; retain the original object and its descriptors.
            const observedProps = Object.create(Object.getPrototypeOf(props), {
              ...Object.getOwnPropertyDescriptors(props), onClick: { ...clickDescriptor, value: onClick },
            });
            if (!Object.isExtensible(props)) Object.preventExtensions(observedProps);
            Object.defineProperty(anchor, slot, { ...descriptor, value: observedProps });
            restore.push(() => {
              if (Object.getOwnPropertyDescriptor(anchor, slot)?.value === observedProps)
                Object.defineProperty(anchor, slot, descriptor);
            });
          }
        }
      }
      try {
        for (const [name, wrapper] of [['click', observedClick], ['showPicker', observedShowPicker]] as const) {
          if (typeof proto[name] !== 'function') continue;
          const descriptor = Object.getOwnPropertyDescriptor(proto, name);
          Object.defineProperty(proto, name, { ...(descriptor ?? { configurable: true, writable: true }), value: wrapper });
          restore.push(() => {
            if (proto[name] !== wrapper) return;
            if (descriptor) Object.defineProperty(proto, name, descriptor);
            else Reflect.deleteProperty(proto, name);
          });
        }
      } catch (error) { for (const reset of [...restore].reverse()) reset(); throw error; }
      document.addEventListener('click', capture, true);
      return {
        // Target and bubbling handlers may cancel a click after capture. Inspect the same event after dispatch.
        result: () => ({
          activated: fileClick?.eventPhase === Event.NONE && !fileClick.defaultPrevented,
          multiple: active?.multiple, ambiguous, events,
        }),
        stop: () => {
          document.removeEventListener('click', capture, true);
          for (const kind of ['cancel', 'input', 'change']) active?.removeEventListener(kind, record);
          for (const reset of [...restore].reverse()) reset();
        },
      };
    }, expected ?? null);
}

type NativeDialog = { kind: 'file-chooser'; title: string; multiple: boolean };
type ActivationWatch = Awaited<ReturnType<typeof watchActivation>>;

export async function withOpenedNativeDialog<T>(native: NativeAction, action: Trigger,
  body: (dialog: NativeDialog, observed: ActivationWatch) => Promise<T>, testInfo?: NativePickerOptions['testInfo'],
  onClickStart?: () => void) {
  const trigger = 'trigger' in action ? action.trigger : action;
  const input = 'trigger' in action ? action.input : undefined;
  let observed: ActivationWatch | undefined;
  let clickStarted = false;
  return withNativeCleanup({ testInfo, cleanup: [
    ['Снять страницу перед закрытием диалога', failed => failed && clickStarted && captureBeforeCleanup(() => trigger.page(), testInfo)],
    ['Закрыть системный диалог', failed => failed && clickStarted && native('dismiss')],
    ['Остановить наблюдение за полем выбора файла', () => observed?.evaluate(watch => watch.stop())],
    ['Освободить наблюдатель поля выбора файла', () => observed?.dispose()],
  ] }, async () => {
    const expected = await input?.elementHandle();
    const watch = await withNativeCleanup({ testInfo, cleanup: [
      ['Освободить ссылку на ожидаемое поле выбора файла', () => expected?.dispose()],
    ] }, async () => {
      observed = await watchActivation(trigger, expected);
      return observed;
    });
    // A click can reject after it has already opened the dialog.
    onClickStart?.();
    clickStarted = true;
    await trigger.click();
    const state = await watch.evaluate(observer => observer.result());
    if (!state.activated || state.ambiguous) throw Error('Не подтверждено точное поле выбора файла.');
    const title = await native('visible');
    const displayed = await watch.evaluate(observer => observer.result());
    if (!displayed.activated || displayed.ambiguous) throw Error('Не подтверждено точное поле выбора файла.');
    return body({ kind: 'file-chooser', title, multiple: state.multiple === true }, watch);
  });
}

export function nativePicker(native: NativeAction, testInfo?: NativePickerOptions['testInfo']) {
  return {
    async verifyAndCancel(
      action: Trigger,
      whileOpen: (dialog: NativeDialog) => void | Promise<void>,
      runCancel: (cancel: () => Promise<void>) => Promise<void> = cancel => cancel(),
    ) {
      await withOpenedNativeDialog(native, action, async (dialog, observed) => {
        await whileOpen(dialog);
        let canceled = false;
        await runCancel(async () => {
          await native('cancel');
          const message = 'Нативная отмена вернула пустой выбор без вложения';
          await expect.poll(() => observed.evaluate(watch => watch.result().events.length), { message }).toBeGreaterThan(0);
          expect(await observed.evaluate(watch => watch.result()), message).toEqual({
            activated: true, multiple: dialog.multiple, ambiguous: false, events: [{ kind: 'cancel', trusted: true, files: 0 }],
          });
          canceled = true;
        });
        if (!canceled) throw Error('Не выполнено нажатие Cancel.');
      }, testInfo);
    },
  };
}
