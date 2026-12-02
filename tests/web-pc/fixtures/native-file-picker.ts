import { chromium, firefox, webkit, expect, type Browser, type BrowserServer, type Locator, type Page, type TestInfo } from '@playwright/test';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { BEFORE_CLEANUP_SCREENSHOT } from '../../../automation/runner/test-cleanup';
import { beginNativeBrowserObservation, bindNativeBrowser } from '../../../automation/runner/attempt-browser-evidence';
import { browserProfile, requireYandexExecutable, verifiedYandexExecutableKey, type BrowserId } from '../../../automation/runner/browsers';
import { gtkController } from './group-details/gtk-avatar-controller';

const command = promisify(execFile);
export type NativeAction = (name: 'visible' | 'folder' | 'first' | 'last' | 'open' | 'cancel' | 'dismiss') => Promise<string>;

async function bounded<T>(work: Promise<T>, millis: number, reason: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error(reason)), millis);
    })]);
  } finally { clearTimeout(timer); }
}

export async function withNativeFileBrowser(browserId: BrowserId,
  body: (browser: Browser, native: NativeAction, files: string) => Promise<void>, source?: Page) {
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
    GTK_THEME: 'Adwaita', GDK_BACKEND: 'x11', NO_AT_BRIDGE: '1', GDK_SCALE: '1', GDK_DPI_SCALE: '1',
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
  source?.on('close', sourceClosed);
  if (source?.isClosed()) sourceClosed();
  let serverBrowser: BrowserServer | undefined;
  let stop: (() => Promise<void>) | undefined;
  try {
    abort.signal.throwIfAborted();
    const gtkConfig = join(env.XDG_CONFIG_HOME, 'gtk-3.0');
    await Promise.all([mkdir(env.HOME), mkdir(files), mkdir(gtkConfig, { recursive: true })]);
    // The first GTK bookmark opens precisely the two calibration files, even when Firefox creates ~/Downloads.
    await writeFile(join(gtkConfig, 'bookmarks'), pathToFileURL(files).href + ' R7 picker samples\n');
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
    const line = await bounded(Promise.race([once(lines, 'line').then(([value]) => value), interrupted, closed.then(() => {
      throw Error('Не удалось открыть отдельный Xvfb.');
    })]), 8000, 'Private Xvfb setup timed out.').finally(() => lines.close());
    abort.signal.throwIfAborted();
    const [display, auth, bus] = String(line).split('|');
    if (!/^:\d+$/.test(display) || !auth || !bus) throw Error('Не получено изолированное окружение GTK.');
    Object.assign(env, { DISPLAY: display, XAUTHORITY: auth, DBUS_SESSION_BUS_ADDRESS: bus, R7_NATIVE_DISPLAY: display });
    const engine = { chromium, firefox, webkit }[profile.engine];
    const launch = engine.launchServer({
      timeout: setupMillis, headless: false, env, channel: profile.channel, executablePath: profile.executablePath,
      args: profile.engine === 'chromium' ? ['--lang=en-US', '--disable-dev-shm-usage'] : [],
    }).then(async server => {
      // launchServer has no AbortSignal. A handle delivered after cancellation still belongs to this attempt.
      if (abort.signal.aborted) {
        try { await server.kill(); } finally { await rm(dir, { recursive: true, force: true }); }
        throw abort.signal.reason;
      }
      serverBrowser = server;
      return server;
    });
    const launched = await Promise.race([launch, interrupted]);
    abort.signal.throwIfAborted();
    const pid = launched.process().pid;
    if (!pid) throw Error('Не определён процесс браузера для проверки GTK.');
    const browser = await Promise.race([engine.connect(launched.wsEndpoint(), { timeout: setupMillis }), interrupted]);
    bindNativeBrowser(observation, browser, launched);
    clearTimeout(setupDeadline);
    const nativeEnv = { ...env, R7_NATIVE_OWNER: String(pid) };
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
  } finally {
    clearTimeout(setupDeadline);
    source?.off('close', sourceClosed);
    try {
      if (abort.signal.aborted) {
        // Release Xvfb/DBus even when a launch or connection has not returned.
        try { await stop?.(); } finally { await serverBrowser?.kill(); }
      } else {
        try {
          if (serverBrowser) {
            try { await bounded(serverBrowser.close(), 5_000, 'Browser shutdown'); }
            catch { await serverBrowser.kill(); }
          }
        } finally { await stop?.(); }
      }
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
}

export type NativePickerOptions = {
  source?: Page;
  baseURL?: string;
  browserId: BrowserId;
  testInfo?: Pick<TestInfo, 'attach' | 'attachments'>;
};

async function captureBeforeCleanup(page: Page, testInfo?: NativePickerOptions['testInfo']) {
  if (!testInfo || testInfo.attachments.some(({ name }) => name === BEFORE_CLEANUP_SCREENSHOT)) return;
  try {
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
  const context = await browser.newContext({ storageState: await source?.context().storageState(), baseURL, locale: 'ru-RU' });
  let page: Page | undefined;
  try {
    page = await context.newPage();
    await body(page);
  } catch (error) {
    if (page) await captureBeforeCleanup(page, testInfo);
    throw error;
  } finally { await context.close(); }
}

export async function withNativeFilePicker(options: NativePickerOptions,
  body: (page: Page, picker: ReturnType<typeof nativePicker>) => Promise<void>) {
  await withNativeFileBrowser(options.browserId, (browser, native) =>
    withNativePage(browser, options, page => body(page, nativePicker(native, options.testInfo))), options.source);
}

type Trigger = Locator | { trigger: Locator; input: Locator };

async function watchActivation(trigger: Locator, input?: Locator) {
  const expected = await input?.elementHandle();
  try {
    return await trigger.evaluateHandle((command, expected) => {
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
      const capture = (event: Event) => {
        if (!event.isTrusted) return;
        const path = event.composedPath();
        if (path.includes(command)) {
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
          (cause.currentTarget === command || (menuItem !== null && cause.currentTarget === menuItem));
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
      } catch (error) { restore.forEach(reset => reset()); throw error; }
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
          restore.forEach(reset => reset());
        },
      };
    }, expected ?? null);
  } finally { await expected?.dispose(); }
}

type NativeDialog = { role: 'GtkFileChooserDialog'; title: string; multiple: boolean };
type ActivationWatch = Awaited<ReturnType<typeof watchActivation>>;

export async function withOpenedNativeDialog<T>(native: NativeAction, action: Trigger,
  body: (dialog: NativeDialog, observed: ActivationWatch) => Promise<T>, testInfo?: NativePickerOptions['testInfo']) {
  const trigger = 'trigger' in action ? action.trigger : action;
  const observed = await watchActivation(trigger, 'trigger' in action ? action.input : undefined);
  try {
    await trigger.click();
    const title = await native('visible');
    const state = await observed.evaluate(watch => watch.result());
    if (!state.activated || state.ambiguous) throw Error('Не подтверждено точное поле выбора файла.');
    return await body({ role: 'GtkFileChooserDialog', title, multiple: state.multiple === true }, observed);
  } catch (error) {
    await captureBeforeCleanup(trigger.page(), testInfo);
    await native('dismiss');
    throw error;
  } finally {
    try { await observed.evaluate(watch => watch.stop()); } finally { await observed.dispose(); }
  }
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
