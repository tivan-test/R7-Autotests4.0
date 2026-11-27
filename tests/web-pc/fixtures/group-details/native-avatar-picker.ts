import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withNativeFileBrowser, type NativeAction } from '../native-file-picker';

const png = 'a-control.png', txt = 'z-probe.txt';

async function systemDialog(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.setInterceptFileChooserDialog',{enabled:false});
}

async function observeFile(input: Locator) {
  return input.evaluateHandle(el => {
    const event = { kind:'', name:'', trusted:false };
    for (const kind of ['cancel','change']) el.addEventListener(kind,e => {
      event.kind=e.type; event.trusted=e.isTrusted;
      event.name=(el as HTMLInputElement).files?.[0]?.name ?? '';
    },{once:true});
    return event;
  });
}

async function calibrate(browser: Browser, native: NativeAction) {
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await page.setContent('<input type="file" aria-label="Контроль" accept=".txt,.png">');
    await systemDialog(page);
    const file=page.getByLabel('Контроль');
    const signature = async (which:'first'|'last', name:string) => {
      const event=await observeFile(file);
      try {
        await file.click({noWaitAfter:true});
        const fingerprint=await native(which);
        await native('open');
        await expect.poll(() => event.jsonValue()).toEqual({kind:'change',name,trusted:true});
        return fingerprint;
      } finally { await event.dispose(); }
    };
    const first=await signature('first',png), last=await signature('last',txt);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(last).toMatch(/^[0-9a-f]{64}$/);
    expect(first).not.toBe(last);
    return { first,last };
  } finally { await context.close(); }
}

export async function withNativeAvatar(source: Page, baseURL: string|undefined,
  body: (page:Page, picker:Awaited<ReturnType<typeof avatarPicker>>) => Promise<void>) {
  if (!baseURL) throw Error('Для штатного мастера требуется адрес стенда.');
  await withNativeFileBrowser(undefined, async (browser,native,files) => {
    await writeFile(join(files,png),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+a7H8AAAAASUVORK5CYII=','base64'));
    await writeFile(join(files,txt),'TEST ordinary text file\n');
    const names=await calibrate(browser,native);
    const context=await browser.newContext({storageState:await source.context().storageState(),baseURL,locale:'ru-RU'});
    try {
      const page=await context.newPage();
      await systemDialog(page);
      const picker=await avatarPicker(native,names);
      try {await body(page,picker);} finally {await picker.dismiss();}
    } finally { await context.close(); }
  });
}

async function avatarPicker(native:NativeAction, names:{first:string;last:string}) {
  return {
    async inspect(button:Locator) {
      await button.click({noWaitAfter:true});
      expect(await native('first')).toBe(names.first);
      const last=await native('last');
      expect([names.first,names.last]).toContain(last);
      return last===names.last;
    },
    observeFile,
    open:()=>native('open'),
    cancel:()=>native('cancel'),
    dismiss:()=>native('dismiss'),
  };
}
