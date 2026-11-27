import { expect, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { withNativeAvatar } from '../../tests/web-pc/fixtures/group-details/native-avatar-picker';
import { withNativeFilePicker } from '../../tests/web-pc/fixtures/native-file-picker';

// Requires Chromium and the native GTK/Xvfb stack supplied by the Docker Runner.
const nativeTest = test.skipIf(process.env.R7_TEST_NATIVE_PICKER !== '1');

nativeTest('a file action shows the native dialog and Escape cancels it without selecting a file', async () => {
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
