import { expect, test } from 'bun:test';
import { chromium, type Page, type TestInfo } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BEFORE_CLEANUP_SCREENSHOT } from '../runner/test-cleanup';
import { gtkController } from '../../tests/web-pc/fixtures/group-details/gtk-avatar-controller';
import { withNativeAvatar } from '../../tests/web-pc/fixtures/group-details/native-avatar-picker';
import { withNativeFilePicker } from '../../tests/web-pc/fixtures/native-file-picker';

// Requires Chromium and the native GTK/Xvfb stack supplied by the Docker Runner.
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
  const options = { testInfo };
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
dialog = c.c_void_p(gtk.gtk_file_chooser_dialog_new(
    b'Open File', None, 0, b'Cancel', -6, b'Open', -3, None))

# Ignore Escape even though the real GTK Cancel button remains actionable.
keep_open = c.CFUNCTYPE(c.c_int, c.c_void_p, c.c_void_p, c.c_void_p)(lambda *_: 1)
gobject.g_signal_connect_data(dialog, b'key-press-event', keep_open, None, None, 0)
os.environ['R7_NATIVE_DISPLAY'] = os.environ['DISPLAY']
controller = subprocess.Popen([sys.executable, '-c', sys.argv[1], 'cancel'],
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
  await withNativeFilePicker({}, async (page, picker) => {
    for (const [multiple, expectedTitle] of [[false, 'Open File'], [true, 'Open Files']] as const) {
      await page.setContent(`
        <button>Attachment</button>
        <output aria-label="File events">waiting</output>
        <script>
          document.querySelector('button').onclick = () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.multiple = ${multiple};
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
      await picker.verifyAndCancel(page.getByRole('button', { name: 'Attachment' }), async title => {
        expect(title).toBe(expectedTitle);
        expect(await events.textContent()).toBe('waiting');
      });
      expect(JSON.parse(await events.textContent() ?? '')).toEqual({ kind: 'cancel', trusted: true, files: 0 });
    }
  });
}, 30_000);

nativeTest('an avatar file filter hides the text file while an unfiltered chooser offers it', async () => {
  const browser = await chromium.launch();
  try {
    const source = await browser.newPage();
    await withNativeAvatar(source, 'http://127.0.0.1', async (page, picker) => {
      await page.setContent(`
        <input type="file" aria-label="Image" accept="image/png">
        <input type="file" aria-label="Unfiltered">`);
      const image = page.getByLabel('Image');
      expect(await picker.inspect(image)).toBe(false);
      await picker.cancel();
      expect(await image.inputValue()).toBe('');
      const unfiltered = page.getByLabel('Unfiltered');
      expect(await picker.inspect(unfiltered)).toBe(true);
      await picker.open();
      expect(await unfiltered.inputValue()).toEndWith('z-probe.txt');
    });
  } finally { await browser.close(); }
}, 30_000);
