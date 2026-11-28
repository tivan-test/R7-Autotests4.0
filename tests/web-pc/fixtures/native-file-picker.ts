import { chromium, expect, type Browser, type CDPSession, type Locator, type Page, type TestInfo } from '@playwright/test';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { BEFORE_CLEANUP_SCREENSHOT } from '../../../automation/runner/test-cleanup';
import { gtkController } from './group-details/gtk-avatar-controller';

const command = promisify(execFile);
export type NativeAction = (name: 'visible' | 'first' | 'last' | 'open' | 'cancel' | 'dismiss') => Promise<string>;

async function bounded<T>(work: Promise<T>, millis: number, reason: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error(reason)), millis);
    })]);
  } finally { clearTimeout(timer); }
}

export async function withNativeFileBrowser(channel: string | undefined,
  body: (browser: Browser, native: NativeAction, files: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'r7-native-picker-'));
  const files = join(dir, 'files');
  const env: Record<string, string> = {
    HOME: files, TMPDIR: dir, XDG_CONFIG_HOME: join(dir, 'config'), XDG_CACHE_HOME: join(dir, 'cache'),
    XDG_DATA_HOME: join(dir, 'data'), PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8',
    GTK_THEME: 'Adwaita', GDK_BACKEND: 'x11', NO_AT_BRIDGE: '1', GDK_SCALE: '1', GDK_DPI_SCALE: '1',
  };
  let browser: Browser | undefined;
  let stop: (() => Promise<void>) | undefined;
  try {
    await mkdir(files);
    const server = spawn('xvfb-run', ['-a', '-s', '-screen 0 1280x960x24 -nolisten tcp', 'dbus-run-session', '--', 'sh', '-c',
      'printf "%s|%s|%s\\n" "$DISPLAY" "$XAUTHORITY" "$DBUS_SESSION_BUS_ADDRESS"; cat >/dev/null'],
    { env, detached: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const closed = once(server, 'close');
    void closed.catch(() => {});
    stop = async () => {
      server.stdin.end();
      for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
        try { await bounded(closed, 2500, 'Xvfb shutdown'); return; }
        catch (error) {
          if (!server.pid || server.exitCode !== null || server.signalCode !== null) throw error;
          // The detached process group belongs to this test and its own X display.
          try { process.kill(-server.pid, signal); }
          catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err; }
        }
      }
      await bounded(closed, 2500, 'Private Xvfb did not exit.');
    };
    const lines = createInterface({ input: server.stdout });
    const [line] = await bounded(Promise.race([once(lines, 'line'), closed.then(() => {
      throw Error('Не удалось открыть отдельный Xvfb.');
    })]), 8000, 'Private Xvfb setup timed out.');
    lines.close();
    const [display, auth, bus] = String(line).split('|');
    if (!/^:\d+$/.test(display) || !auth || !bus) throw Error('Не получено изолированное окружение GTK.');
    Object.assign(env, { DISPLAY: display, XAUTHORITY: auth, DBUS_SESSION_BUS_ADDRESS: bus, R7_NATIVE_DISPLAY: display });
    const native: NativeAction = async name => {
      try {
        const result = await command('python3', ['-c', gtkController, name], { env, timeout: 11_000, maxBuffer: 4096 });
        return result.stdout.trim();
      } catch { throw Error(`GTK: не удалось подтвердить действие ${name}`); }
    };
    browser = await chromium.launch({ channel, headless: false, env, args: ['--lang=en-US', '--disable-dev-shm-usage'] });
    await body(browser, native, files);
  } finally {
    try { await browser?.close(); } finally {
      try { await stop?.(); } finally { await rm(dir, { recursive: true, force: true }); }
    }
  }
}

type NativePickerOptions = {
  source?: Page;
  baseURL?: string;
  channel?: string;
  testInfo?: Pick<TestInfo, 'attach' | 'attachments'>;
};

export async function withNativeFilePicker(options: NativePickerOptions,
  body: (page: Page, picker: ReturnType<typeof nativePicker>) => Promise<void>) {
  const { source, baseURL, channel, testInfo } = options;
  await withNativeFileBrowser(channel, async (browser, native) => {
    const context = await browser.newContext({ storageState: await source?.context().storageState(), baseURL, locale: 'ru-RU' });
    let page: Page | undefined;
    try {
      page = await context.newPage();
      await body(page, nativePicker(native));
    } catch (error) {
      if (page && testInfo && !testInfo.attachments.some(({ name }) => name === BEFORE_CLEANUP_SCREENSHOT)) {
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
      throw error;
    } finally { await context.close(); }
  });
}

async function watchFileInput(session: CDPSession, backendNodeId: number) {
  const { object } = await session.send('DOM.resolveNode', { backendNodeId });
  const { result, exceptionDetails } = await session.send('Runtime.callFunctionOn', {
    objectId: object.objectId,
    functionDeclaration: `function () {
      const field = this;
      if (!(field instanceof HTMLInputElement) || field.type !== 'file') throw new Error('Expected file input');
      const kinds = ['cancel', 'change', 'input'];
      const events = { cancel: 0, change: 0, input: 0, trusted: false, files: -1 };
      const record = event => {
        events[event.type]++;
        events.trusted = event.isTrusted;
        events.files = field.files.length;
      };
      for (const kind of kinds) field.addEventListener(kind, record);
      return { events, stop: () => kinds.forEach(kind => field.removeEventListener(kind, record)) };
    }`,
  });
  const objectId = result.objectId;
  if (exceptionDetails || !objectId) throw Error('Chromium не подтвердил открытие поля выбора файла.');
  return {
    async events() {
      const { result } = await session.send('Runtime.callFunctionOn', {
        objectId, functionDeclaration: 'function () { return this.events; }', returnByValue: true,
      });
      return result.value;
    },
    async stop() {
      await session.send('Runtime.callFunctionOn', { objectId, functionDeclaration: 'function () { this.stop(); }' });
    },
  };
}

function nativePicker(native: NativeAction) {
  return {
    async verifyAndCancel(
      trigger: Locator,
      whileOpen: (title: string) => void | Promise<void>,
      runCancel: (cancel: () => Promise<void>) => Promise<void> = cancel => cancel(),
    ) {
      const page = trigger.page();
      const session = await page.context().newCDPSession(page);
      let input: Awaited<ReturnType<typeof watchFileInput>> | undefined;
      try {
        // Observe the input via CDP without enabling Playwright's file chooser interception.
        await session.send('Page.enable', { enableFileChooserOpenedEvent: true });
        const chooser = new Promise<{ backendNodeId?: number }>(resolve => {
          session.once('Page.fileChooserOpened', resolve);
        });
        await trigger.click({ noWaitAfter: true });
        const [title, { backendNodeId }] = await Promise.all([
          native('visible'), bounded(chooser, 8000, 'Chromium не сообщил об открытии выбора файла.'),
        ]);
        if (!backendNodeId) throw Error('Chromium не указал поле выбора файла.');
        const observed = await watchFileInput(session, backendNodeId);
        input = observed;
        await whileOpen(title);
        await runCancel(async () => {
          await native('cancel');
          await expect.poll(observed.events, { message: 'Нативная отмена вернула пустой выбор без вложения' })
            .toEqual({ cancel: 1, change: 0, input: 0, trusted: true, files: 0 });
        });
      } finally {
        try { await native('dismiss'); } finally {
          try { await input?.stop(); } finally { await session.detach(); }
        }
      }
    },
  };
}
