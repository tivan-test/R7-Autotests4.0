import { expect, spyOn, test } from 'bun:test';
import { chromium, firefox, webkit, expect as pwExpect, type BrowserServer, type Page, type TestInfo } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { browserProfile, normalizeBrowsers } from '../runner/browsers';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { menuOptionIn } from '../../tests/web-pc/fixtures/attachment-ui';
import { BEFORE_CLEANUP_SCREENSHOT } from '../runner/test-cleanup';
import { gtkController } from '../../tests/web-pc/fixtures/group-details/gtk-avatar-controller';
import { withNativeAvatar } from '../../tests/web-pc/fixtures/group-details/native-avatar-picker';
import { nativePicker, withNativeFileBrowser, withNativeFilePicker } from '../../tests/web-pc/fixtures/native-file-picker';

// Native contracts require the dedicated Linux GTK/Xvfb stack.
const [browserId] = normalizeBrowsers(process.env.R7_NATIVE_PROFILE ?? 'chromium');
const nativeTest = test.skipIf(process.env.R7_TEST_NATIVE_PICKER !== '1');

nativeTest('an early setup failure attaches the native product page before closing it', async () => {
  const original = Error('Early setup failed');
  let product: Page | undefined;
  let captured: { name: string; contentType?: string; body?: string | Buffer; closed?: boolean } | undefined;
  const testInfo: Pick<TestInfo, 'attachments' | 'attach'> = {
    attachments: [],
    async attach(name, options) {
      captured = { name, ...options, closed: product?.isClosed() };
    },
  };
  const options = { testInfo, browserId };
  await expect(withNativeFilePicker(options, async page => {
    product = page;
    await page.setContent('<h1>Native product setup</h1>');
    throw original;
  })).rejects.toBe(original);
  expect(captured).toMatchObject({ name: BEFORE_CLEANUP_SCREENSHOT, contentType: 'image/png', closed: false });
  expect(Buffer.from(captured?.body ?? '').subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(product?.isClosed()).toBe(true);
}, 25_000);

nativeTest('Cancel clicks the GTK button when keyboard dismissal is disabled', async () => {
  const dialogHarness = String.raw`
import ctypes as c
import os, subprocess, sys

gtk = c.CDLL('libgtk-3.so.0')
gobject = c.CDLL('libgobject-2.0.so.0')
glib = c.CDLL('libglib-2.0.so.0')
gdk = c.CDLL('libgdk-3.so.0')
gtk.gtk_init(None, None)
gtk.gtk_file_chooser_dialog_new.restype = c.c_void_p
gtk.gtk_window_new.restype = c.c_void_p
parent = c.c_void_p(gtk.gtk_window_new(0))
gtk.gtk_window_set_title(parent, b'Open File')
gtk.gtk_widget_show(parent)
dialog = c.c_void_p(gtk.gtk_file_chooser_dialog_new(
    b'Open File', parent, 0, b'Cancel', -6, b'Open', -3, None))

# Ignore Escape even though the real GTK Cancel button remains actionable.
keep_open = c.CFUNCTYPE(c.c_int, c.c_void_p, c.c_void_p, c.c_void_p)(lambda *_: 1)
gobject.g_signal_connect_data(dialog, b'key-press-event', keep_open, None, None, 0)
os.environ['R7_NATIVE_OWNER'] = str(os.getpid())
os.environ['R7_NATIVE_DISPLAY'] = os.environ['DISPLAY']
# Even with the matching title, the chooser belongs to a different PID for the first query.
driver = """
import os, subprocess, sys
args = [sys.executable, '-c', sys.argv[1]]
wrong = subprocess.run(args + ['visible'], env={**os.environ, 'R7_NATIVE_OWNER': str(os.getpid())},
                       capture_output=True, timeout=10)
if wrong.returncode == 0: raise RuntimeError('Accepted foreign dialog')
subprocess.run(args + ['cancel'], check=True, timeout=10)
"""
controller = subprocess.Popen([sys.executable, '-c', driver, sys.argv[1]],
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE)

@c.CFUNCTYPE(c.c_int, c.c_void_p)
def stop_on_failure(_):
    if controller.poll() is None:
        return 1
    gtk.gtk_dialog_response(dialog, -7)
    return 0

glib.g_timeout_add(50, stop_on_failure, None)
response = gtk.gtk_dialog_run(dialog)
gtk.gtk_widget_destroy(dialog)
gdk.gdk_display_get_default.restype = c.c_void_p
gdk.gdk_display_flush(c.c_void_p(gdk.gdk_display_get_default()))
_, error = controller.communicate(timeout=10)
if response == -6 and controller.returncode != 0:
    raise RuntimeError(error.decode())
print(response)
`;
  const { stdout } = await promisify(execFile)('xvfb-run', [
    '-a', '-s', '-screen 0 1280x960x24 -nolisten tcp', 'dbus-run-session', '--', 'python3', '-c', dialogHarness, gtkController,
  ], {
    env: { ...process.env, GTK_THEME: 'Adwaita', GDK_BACKEND: 'x11', GDK_SCALE: '1', GDK_DPI_SCALE: '1',
      GSETTINGS_BACKEND: 'memory', NO_AT_BRIDGE: '1', LANG: 'C.UTF-8' },
    timeout: 20_000,
  });
  expect(stdout.trim()).toBe('-6'); // GTK_RESPONSE_CANCEL
}, 25_000);

nativeTest('a file action shows the native dialog and Cancel closes it without selecting a file', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    for (const multiple of [false, true]) {
      await page.setContent(`
        <button>Attachment</button>
        <output aria-label="File events">waiting</output>
        <script>
          document.querySelector('button').onclick = () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.multiple = ${multiple};
            if (!input.multiple) document.body.append(input);
            for (const type of ['cancel', 'change', 'input']) {
              input.addEventListener(type, event => {
                document.querySelector('output').textContent = JSON.stringify({
                  kind: event.type, trusted: event.isTrusted, files: input.files.length,
                });
              });
            }
            input.click();
          };
        </script>`);
      const events = page.getByLabel('File events');
      await picker.verifyAndCancel(page.getByRole('button', { name: 'Attachment' }), async dialog => {
        expect(dialog.role).toBe('GtkFileChooserDialog');
        expect(dialog.title.length).toBeGreaterThan(0);
        expect(dialog.multiple).toBe(multiple);
        expect(await events.textContent()).toBe('waiting');
      });
      expect(JSON.parse(await events.textContent() ?? '')).toEqual({ kind: 'cancel', trusted: true, files: 0 });
    }
  });
}, 30_000);

nativeTest('an avatar file filter hides the text file while an unfiltered chooser offers it', async () => {
  await withNativeAvatar({ browserId, baseURL: 'http://127.0.0.1' }, async (page, picker) => {
    await page.setContent(`
      <input type="file" aria-label="Image" accept="image/png">
      <input type="file" aria-label="Unfiltered">`);
    for (const [label, available] of [['Image', false], ['Unfiltered', true]] as const) {
      const field = page.getByLabel(label);
      const watch = await picker.observeFile(field);
      try {
        expect(await picker.inspect(field, field)).toBe(available);
        if (available) await picker.open();
        else await picker.cancel();
        const expected = available ? { kind: 'change', name: 'z-probe.txt' } : { kind: 'cancel', name: '' };
        expect(await watch.events()).toEqual([{ ...expected, trusted: true }]);
        if (available) expect(await field.inputValue()).toEndWith('z-probe.txt');
        else expect(await field.inputValue()).toBe('');
      } finally { await watch.dispose(); }
    }
  });
}, 60_000);

nativeTest('an observed dialog without a Cancel click cannot satisfy the action', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    await page.setContent('<input type="file">');
    await expect(picker.verifyAndCancel(page.locator('input'), () => {}, async () => {}))
      .rejects.toThrow(/Cancel/);
  });
}, 45_000);

nativeTest('an absent trigger, wrong field or untrusted cancel rejects and the restored label works', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    const originals = await page.evaluateHandle(() => ({
      click: HTMLInputElement.prototype.click,
      own: Object.hasOwn(HTMLInputElement.prototype, 'click'),
    }));
    await page.setContent('<label for="other">Avatar</label><input id="other" type="file"><input id="expected" type="file">');
    const label = page.getByText('Avatar');
    const field = page.locator('#expected');
    const action = { trigger: label, input: field };
    const verify = () => picker.verifyAndCancel(action, () => {});
    await expect(verify()).rejects.toThrow(/точное поле/);
    await label.evaluate(el => { el.setAttribute('for', 'expected'); });
    await field.evaluate(el => el.addEventListener('click', () => el.dispatchEvent(new Event('cancel')), { once: true }));
    await expect(verify()).rejects.toThrow(/Нативная отмена/);
    await label.evaluate(el => { el.remove(); });
    page.setDefaultTimeout(600);
    await expect(verify()).rejects.toThrow();
    await page.locator('body').evaluate(body => body.insertAdjacentHTML('beforeend', '<label for="expected">Avatar</label>'));
    await verify();
    expect(await originals.evaluate(initial => initial.click === HTMLInputElement.prototype.click &&
      initial.own === Object.hasOwn(HTMLInputElement.prototype, 'click'))).toBe(true);
    await originals.dispose();
  });
}, 60_000);

nativeTest('the selected browser rejects a real file Open in place of Cancel', async () => {
  await withNativeFileBrowser(browserId, async (browser, native, files) => {
    expect(browser.browserType().name()).toBe(browserProfile(browserId, {}).engine);
    await writeFile(join(files, 'only.txt'), 'synthetic');
    const page = await browser.newPage();
    await page.setContent('<input type="file">');
    const picker = nativePicker(async action => {
      if (action !== 'cancel') return native(action);
      await native('folder');
      await native('first');
      return native('open');
    });
    await expect(picker.verifyAndCancel(page.locator('input'), () => {})).rejects.toThrow(/Нативная отмена/);
    expect(await page.locator('input').inputValue()).toEndWith('only.txt');
  });
}, 40_000);


nativeTest('closing the source page aborts native work and removes the owned browser and display directory', async () => {
  await withNativeFileBrowser(browserId, async outer => {
    const source = await outer.newPage();
    let ownedBrowser: typeof outer | undefined;
    let ownedFiles = '';
    const attempt = withNativeFileBrowser(browserId, async (browser, _native, files) => {
      ownedBrowser = browser;
      ownedFiles = files;
      const product = await browser.newPage();
      await source.close();
      await product.waitForEvent('close');
    }, source);
    await expect(attempt).rejects.toThrow(/Исходная страница закрыта/);
    expect(ownedBrowser?.isConnected()).toBe(false);
    expect(ownedFiles).not.toBe('');
    await expect(access(ownedFiles)).rejects.toThrow();
    expect(outer.isConnected()).toBe(true);
  });
}, 30_000);

nativeTest('a locator-only command rejects a page listener opening a neighboring file input', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    await page.setContent(`<div data-testid="context-menu">
      <button data-testid="context-menu-item"><span>Attachment</span></button></div>
      <input id="neighbor" type="file"><output>waiting</output>
      <script>
        const text = document.querySelector('span');
        const neighbor = document.querySelector('#neighbor');
        document.addEventListener('click', event => {
          if (event.target === text && event.isTrusted) neighbor.click();
        }, { once: true });
      </script>`);
    const menu = page.getByTestId('context-menu');
    const command = menuOptionIn(menu, 'Attachment');
    const verify = () => picker.verifyAndCancel(command, dialog => {
      expect(dialog.role).toBe('GtkFileChooserDialog');
    });
    expect(await command.isVisible()).toBe(true);
    await expect(verify()).rejects.toThrow(/точное поле/);

    await menu.getByTestId('context-menu-item').evaluate(button => button.addEventListener('click', () => {
      const own = document.createElement('input');
      own.type = 'file';
      own.addEventListener('cancel', event => {
        document.querySelector('output')!.textContent = JSON.stringify({
          trusted: event.isTrusted, attached: own.isConnected, files: own.files!.length,
        });
      });
      own.click();
    }, { once: true }));
    await verify();
    expect(JSON.parse(await page.locator('output').innerText())).toEqual({ trusted: true, attached: false, files: 0 });
  });
}, 45_000);

async function inertCamera(page: Page) {
  await page.setContent('<button>Camera</button><input id="file" type="file" accept="image/png"><output></output>');
  await page.evaluate(() => {
    const camera = document.querySelector('button')!;
    const file = document.querySelector<HTMLInputElement>('input')!;
    camera.onclick = () => { document.querySelector('output')!.textContent = 'clicked'; };
    const timer = setInterval(() => {
      if (document.querySelector('output')!.textContent !== 'clicked') return;
      clearInterval(timer);
      document.querySelector('output')!.textContent = window.event ? 'event active' : 'independent timer';
      file.click();
    }, 50);
  });
  return { trigger: page.getByRole('button', { name: 'Camera' }), input: page.locator('#file') };
}

nativeTest('an independent timer opening the known file input cannot satisfy the camera Cancel', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    const action = await inertCamera(page);
    await expect(picker.verifyAndCancel(action, () => {})).rejects.toThrow(/точное поле/);
    expect(await page.locator('output').innerText()).toBe('independent timer');
    await action.trigger.evaluate(button => button.addEventListener('click', () => {
      document.querySelector<HTMLInputElement>('#file')!.click();
    }, { once: true }));
    await picker.verifyAndCancel(action, () => {});
  });
}, 40_000);

nativeTest('an independent timer cannot satisfy the avatar filter, then the restored label selects or cancels', async () => {
  await withNativeAvatar({ browserId, baseURL: 'http://127.0.0.1' }, async (page, picker) => {
    const { trigger, input } = await inertCamera(page);
    await expect(picker.inspect(trigger, input)).rejects.toThrow(/точное поле/);
    expect(await page.locator('output').innerText()).toBe('independent timer');
    await trigger.evaluate(button => button.outerHTML = '<label for="file">Camera</label>');
    const camera = page.getByText('Camera', { exact: true });
    for (const available of [false, true]) {
      if (available) await input.evaluate(field => field.removeAttribute('accept'));
      const watch = await picker.observeFile(input);
      try {
        expect(await picker.inspect(camera, input)).toBe(available);
        if (available) await picker.open();
        else await picker.cancel();
        const expected = available ? { kind: 'change', name: 'z-probe.txt' } : { kind: 'cancel', name: '' };
        expect(await watch.events()).toEqual([{ ...expected, trusted: true }]);
      } finally { await watch.dispose(); }
    }
  });
}, 60_000);

for (const stage of ['launch', 'connect'] as const) {
  nativeTest(`closing the source at the ${stage} barrier reclaims the owned display before the gate is released`, async () => {
    const profile = browserProfile(browserId, {});
    const engine = { chromium, firefox, webkit }[profile.engine];
    const outer = await engine.launch({ channel: profile.channel });
    const source = await outer.newPage();
    const originalLaunch = engine.launchServer.bind(engine);
    const originalConnect = engine.connect.bind(engine);
    let entered!: () => void, release!: () => void;
    const blocked = new Promise<void>(resolve => { entered = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    let owned: BrowserServer | undefined;
    let directory = '';
    let displayPids: number[] = [];
    let bodyEntered = false;
    let attempt: Promise<unknown> | undefined;
    const launch = spyOn(engine, 'launchServer').mockImplementation(async options => {
      const env = options!.env!;
      directory = env.TMPDIR!;
      const xpid = Number((await readFile('/tmp/.X' + env.DISPLAY!.slice(1) + '-lock', 'utf8')).trim());
      const { stdout } = await promisify(execFile)('dbus-send', [
        '--bus=' + env.DBUS_SESSION_BUS_ADDRESS, '--print-reply', '--dest=org.freedesktop.DBus',
        '/org/freedesktop/DBus', 'org.freedesktop.DBus.GetConnectionUnixProcessID', 'string:org.freedesktop.DBus',
      ]);
      const busPid = Number(stdout.match(/uint32 (\d+)/)?.[1]);
      expect(xpid).toBeGreaterThan(1);
      expect(busPid).toBeGreaterThan(1);
      displayPids = [xpid, busPid];
      // A real headless server can survive the loss of X. Delay handing its handle to the helper.
      owned = await originalLaunch({ ...options, headless: true });
      if (stage === 'launch') { entered(); await gate; }
      return owned;
    });
    const connect = spyOn(engine, 'connect').mockImplementation(async (endpoint: string | Parameters<typeof engine.connect>[0], options?: Parameters<typeof engine.connect>[0]) => {
      if (stage === 'connect') { entered(); await gate; }
      return typeof endpoint === 'string' ? originalConnect(endpoint, options) : originalConnect(endpoint);
    });
    try {
      attempt = withNativeFileBrowser(browserId, async () => { bodyEntered = true; }, source)
        .then(() => 'resolved', (e: Error) => e.message);
      await Promise.race([blocked, attempt.then(result => { throw Error('Setup missed barrier: ' + result); })]);
      await source.close();
      const result = await Promise.race([attempt, Bun.sleep(3000).then(() => 'still pending')]);
      expect(result).toMatch(/Исходная страница закрыта/);
      expect(bodyEntered).toBe(false);
      await expect(access(directory)).rejects.toThrow();
      for (const pid of displayPids) await expect(access('/proc/' + pid)).rejects.toThrow();
      const browserPid = owned!.process().pid!;
      if (stage === 'connect') await expect(access('/proc/' + browserPid)).rejects.toThrow();
      release();
      await pwExpect.poll(() => access('/proc/' + browserPid).then(() => false, () => true)).toBe(true);
      await expect(access(directory)).rejects.toThrow();
      expect(outer.isConnected()).toBe(true);
    } finally {
      release();
      await attempt;
      launch.mockRestore();
      connect.mockRestore();
      await owned?.kill();
      await outer.close();
    }
  }, 40_000);
}

nativeTest('source closure during private display preparation stops Xvfb before any browser launch', async () => {
  const profile = browserProfile(browserId, {});
  const engine = { chromium, firefox, webkit }[profile.engine];
  const outer = await engine.launch({ channel: profile.channel });
  const source = await outer.newPage();
  const barrier = await mkdtemp(join(tmpdir(), 'r7-dbus-barrier-'));
  const originalPath = process.env.PATH;
  const launch = spyOn(engine, 'launchServer');
  let attempt: Promise<unknown> | undefined;
  try {
    // The real Xvfb has started. Hold its child before the private session prints DISPLAY and bus address.
    await writeFile(join(barrier, 'dbus-run-session'), `#!/bin/sh
printf '%s|%s|%s\\n' "$TMPDIR" "$DISPLAY" "$$" > "$(dirname "$0")/ready"
exec cat >/dev/null
`, { mode: 0o755 });
    process.env.PATH = barrier + ':' + originalPath;
    attempt = withNativeFileBrowser(browserId, async () => { throw Error('Unexpected body'); }, source)
      .then(() => 'resolved', (e: Error) => e.message);
    const marker = join(barrier, 'ready');
    await pwExpect.poll(() => readFile(marker, 'utf8').catch(() => '')).toMatch(/\|:\d+\|\d+/);
    const [dir, display, childPid] = (await readFile(marker, 'utf8')).trim().split('|');
    const xpid = (await readFile('/tmp/.X' + display.slice(1) + '-lock', 'utf8')).trim();
    await source.close();
    const result = await Promise.race([attempt, Bun.sleep(3000).then(() => 'still pending')]);
    expect(result).toMatch(/Исходная страница закрыта/);
    expect(launch).not.toHaveBeenCalled();
    for (const path of [dir, '/proc/' + xpid, '/proc/' + childPid]) await expect(access(path)).rejects.toThrow();
  } finally {
    process.env.PATH = originalPath;
    await attempt;
    launch.mockRestore();
    await rm(barrier, { recursive: true, force: true });
    await outer.close();
  }
}, 20_000);

async function blockedFileDefault(page: Page, route: 'label' | 'button' | 'input', cached = false) {
  await page.setContent('<label for="file">Camera</label><button>Attachment</button><input id="file" type="file" accept="image/png"><output/>');
  await page.evaluate(({ route, cached }) => {
    const file = document.querySelector<HTMLInputElement>('#file')!;
    const output = document.querySelector('output')!;
    const original = file.showPicker.bind(file);
    if (route === 'button') document.querySelector('button')!.onclick = () => file.click();
    file.addEventListener('click', event => {
      event.preventDefault();
      output.dataset.prevented = String(event.defaultPrevented);
      output.dataset.trusted = String(event.isTrusted);
    }, { once: true });
    const timer = setInterval(() => {
      if (!output.dataset.prevented) return;
      clearInterval(timer);
      output.dataset.source = window.event ? 'event' : 'timer';
      if (cached) original();
      else file.showPicker();
      output.dataset.opened = 'yes';
    }, 50);
  }, { route, cached });
  const input = page.locator('#file');
  const trigger = route === 'label' ? page.getByText('Camera', { exact: true }) :
    route === 'button' ? page.getByRole('button', { name: 'Attachment' }) : input;
  return { trigger, input };
}

async function expectIndependentOpen(page: Page, trusted: boolean) {
  expect(await page.locator('output').evaluate(output => ({ ...(output as HTMLElement).dataset })))
    .toEqual({ prevented: 'true', trusted: String(trusted), source: 'timer', opened: 'yes' });
}

nativeTest('a prevented label activation plus independent showPicker cannot satisfy camera Cancel', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    const camera = await blockedFileDefault(page, 'label');
    const restored = await page.evaluateHandle(() => {
      const proto = HTMLInputElement.prototype;
      const checks = (['click', 'showPicker'] as const).map(name => {
        const method = proto[name], original = Object.getOwnPropertyDescriptor(proto, name);
        return () => {
          const current = Object.getOwnPropertyDescriptor(proto, name);
          return proto[name] === method && !!original === !!current && current?.writable === original?.writable &&
            current?.enumerable === original?.enumerable && current?.configurable === original?.configurable;
        };
      });
      return () => checks.every(check => check());
    });
    const verify = () => picker.verifyAndCancel(camera, () => {});
    try {
      await expect(verify()).rejects.toThrow(/точное поле/);
      await expectIndependentOpen(page, true);
      expect(await restored.evaluate(check => check())).toBe(true);
      await verify(); // The one-shot preventDefault listener has been removed.
      expect(await restored.evaluate(check => check())).toBe(true);
    } finally { await restored.dispose(); }
  });
}, 45_000);

nativeTest('a prevented label activation plus independent showPicker cannot satisfy the avatar filter', async () => {
  await withNativeAvatar({ browserId, baseURL: 'http://127.0.0.1' }, async (page, picker) => {
    const { trigger, input } = await blockedFileDefault(page, 'label');
    const inspect = async () => {
      const available = await picker.inspect(trigger, input);
      if (available) await picker.open();
      else await picker.cancel();
      return available;
    };
    await expect(inspect()).rejects.toThrow(/точное поле/);
    await expectIndependentOpen(page, true);
    for (const available of [false, true]) {
      if (available) await input.evaluate(field => field.removeAttribute('accept'));
      const watch = await picker.observeFile(input);
      try {
        expect(await inspect()).toBe(available);
        const expected = available ? { kind: 'change', name: 'z-probe.txt' } : { kind: 'cancel', name: '' };
        expect(await watch.events()).toEqual([{ ...expected, trusted: true }]);
      } finally { await watch.dispose(); }
    }
  });
}, 60_000);

nativeTest('a canceled button or direct input activation cannot authorize a cached showPicker', async () => {
  await withNativeFilePicker({ browserId }, async (page, picker) => {
    for (const route of ['button', 'input'] as const) {
      const { trigger } = await blockedFileDefault(page, route, true);
      const verify = () => picker.verifyAndCancel(trigger, () => {});
      await expect(verify()).rejects.toThrow(/точное поле/);
      await expectIndependentOpen(page, route === 'input');
      await verify();
    }
  });
}, 60_000);
