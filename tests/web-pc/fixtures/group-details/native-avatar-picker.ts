import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withNativeCleanup, withNativeFileBrowser, withNativePage, withOpenedNativeDialog, type NativeAction, type NativePickerOptions } from '../native-file-picker';

const png = 'a-control.png', txt = 'z-probe.txt';

async function observeFile(input: Locator, testInfo?: NativePickerOptions['testInfo']) {
  const handle = await input.evaluateHandle(el => {
    if (!(el instanceof HTMLInputElement) || el.type !== 'file') throw Error('Ожидалось поле выбора файла.');
    const events: { kind: string; name: string; trusted: boolean }[] = [];
    const record = (event: Event) => {
      events.push({ kind: event.type, trusted: event.isTrusted, name: el.files?.[0]?.name ?? '' });
    };
    for (const kind of ['cancel', 'change']) el.addEventListener(kind, record);
    return { events, stop: () => {
      for (const kind of ['cancel', 'change']) el.removeEventListener(kind, record);
    } };
  });
  const cleanup = [
    ['Остановить наблюдение за файлом аватара', () => handle.evaluate(watch => watch.stop())],
    ['Освободить наблюдатель файла аватара', () => handle.dispose()],
  ] as const;
  return {
    events: () => handle.evaluate(watch => watch.events),
    cleanup,
    dispose: () => withNativeCleanup({ testInfo, cleanup }, () => {}),
  };
}

async function calibrate(browser: Browser, native: NativeAction, testInfo?: NativePickerOptions['testInfo']) {
  const context=await browser.newContext();
  return withNativeCleanup({ testInfo, cleanup: [['Закрыть контекст калибровки аватара', () => context.close()]] }, async () => {
    const page=await context.newPage();
    await page.setContent('<input type="file" aria-label="Контроль" accept=".txt,.png">');
    const file=page.getByLabel('Контроль');
    const signature = async (which:'first'|'last', name:string) => {
      const event=await observeFile(file, testInfo);
      return withNativeCleanup({ testInfo, cleanup: event.cleanup }, async () => {
        await file.click({noWaitAfter:true});
        await native('folder');
        const fingerprint=await native(which);
        await native('open');
        await expect.poll(event.events).toEqual([{kind:'change',name,trusted:true}]);
        return fingerprint;
      });
    };
    const first=await signature('first',png), last=await signature('last',txt);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(last).toMatch(/^[0-9a-f]{64}$/);
    expect(first).not.toBe(last);
    return { first,last };
  });
}

export async function withNativeAvatar(options: NativePickerOptions,
  body: (page: Page, picker: ReturnType<typeof avatarPicker>) => Promise<void>) {
  if (!options.baseURL) throw Error('Для штатного мастера требуется адрес стенда.');
  await withNativeFileBrowser(options.browserId, async (browser,native,files) => {
    await writeFile(join(files,png),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+a7H8AAAAASUVORK5CYII=','base64'));
    await writeFile(join(files,txt),'TEST ordinary text file\n');
    const names=await calibrate(browser,native,options.testInfo);
    await withNativePage(browser, options, page =>
      withNativeAvatarPicker(native, names, picker => body(page, picker), options.testInfo));
  }, options.source, options.testInfo);
}

export function withNativeAvatarPicker(native: NativeAction, names: { first: string; last: string },
  body: (picker: ReturnType<typeof avatarPicker>) => Promise<void>, testInfo?: NativePickerOptions['testInfo']) {
  const picker = avatarPicker(native, names, testInfo);
  return withNativeCleanup({ testInfo, cleanup: [['Закрыть системный диалог аватара', picker.dismiss]] }, () => body(picker));
}

function avatarPicker(native: NativeAction, names: { first: string; last: string }, testInfo?: NativePickerOptions['testInfo']) {
  let dialogMayBeOpen = false;
  const closeDialog = async (action: 'open' | 'cancel' | 'dismiss') => {
    if (action === 'dismiss' && !dialogMayBeOpen) return '';
    const result = await native(action);
    dialogMayBeOpen = false;
    return result;
  };
  return {
    async inspect(trigger: Locator, input: Locator) {
      const dialogAction: NativeAction = action => action === 'dismiss' ? closeDialog(action) : native(action);
      return withOpenedNativeDialog(dialogAction, { trigger, input }, async () => {
        await native('folder');
        expect(await native('first')).toBe(names.first);
        const last = await native('last');
        expect([names.first, names.last]).toContain(last);
        return last === names.last;
      }, testInfo, () => { dialogMayBeOpen = true; });
    },
    observeFile: (input: Locator) => observeFile(input, testInfo),
    open: () => closeDialog('open'),
    cancel: () => closeDialog('cancel'),
    dismiss: () => closeDialog('dismiss'),
  };
}
