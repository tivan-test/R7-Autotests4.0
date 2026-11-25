import { chromium, expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { gtkController } from './gtk-avatar-controller';

const command = promisify(execFile);
const png = 'a-control.png', txt = 'z-probe.txt';
type NativeAction = (name: 'first'|'last'|'open'|'cancel'|'dismiss') => Promise<string>;

async function bounded<T>(work:Promise<T>, millis:number, reason:string) {
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    return await Promise.race([work,new Promise<never>((_,reject) => {
      timer=setTimeout(() => reject(Error(reason)),millis);
    })]);
  } finally { clearTimeout(timer); }
}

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
  const dir=await mkdtemp(join(tmpdir(),'r7-avatar-'));
  const files=join(dir,'files');
  const env: Record<string,string> = {
    HOME:files, TMPDIR:dir, XDG_CONFIG_HOME:join(dir,'config'), XDG_CACHE_HOME:join(dir,'cache'),
    XDG_DATA_HOME:join(dir,'data'), PATH:process.env.PATH ?? '/usr/bin:/bin', LANG:'C.UTF-8',
    GTK_THEME:'Adwaita', GDK_BACKEND:'x11', NO_AT_BRIDGE:'1', GDK_SCALE:'1', GDK_DPI_SCALE:'1',
  };
  let browser:Browser|undefined;
  let context:BrowserContext|undefined;
  let stop: (()=>Promise<void>)|undefined;
  try {
    await mkdir(files);
    await writeFile(join(files,png),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+a7H8AAAAASUVORK5CYII=','base64'));
    await writeFile(join(files,txt),'TEST ordinary text file\n');
    const server=spawn('xvfb-run',['-a','-s','-screen 0 1280x960x24 -nolisten tcp','dbus-run-session','--','sh','-c',
      'printf "%s|%s|%s\\n" "$DISPLAY" "$XAUTHORITY" "$DBUS_SESSION_BUS_ADDRESS"; cat >/dev/null'],
      {env,detached:true,stdio:['pipe','pipe','ignore']});
    const closed=once(server,'close');
    void closed.catch(()=>{});
    stop=async () => {
      server.stdin.end();
      for (const signal of ['SIGTERM','SIGKILL'] as const) {
        try { await bounded(closed,2500,'Xvfb shutdown'); return; }
        catch (error) {
          if (!server.pid || server.exitCode!==null || server.signalCode!==null) throw error;
          // The detached process group belongs to this test and its own X display.
          try { process.kill(-server.pid,signal); }
          catch (err) { if ((err as NodeJS.ErrnoException).code!=='ESRCH') throw err; }
        }
      }
      await bounded(closed,2500,'Private Xvfb did not exit.');
    };
    const lines=createInterface({input:server.stdout});
    const [line]=await bounded(Promise.race([once(lines,'line'),closed.then(()=>{throw Error('Не удалось открыть отдельный Xvfb.');})]),8000,'Private Xvfb setup timed out.');
    lines.close();
    const [display,auth,bus]=String(line).split('|');
    if (!/^:\d+$/.test(display) || !auth || !bus) throw Error('Не получено изолированное окружение GTK.');
    Object.assign(env,{DISPLAY:display,XAUTHORITY:auth,DBUS_SESSION_BUS_ADDRESS:bus,R7_NATIVE_DISPLAY:display});
    const native:NativeAction=async name => {
      try {
        const result=await command('python3',['-c',gtkController,name],{env,timeout:11_000,maxBuffer:4096});
        return result.stdout.trim();
      } catch { throw Error('GTK: не удалось подтвердить действие '+name); }
    };
    browser=await chromium.launch({headless:false,env,args:['--lang=en-US','--disable-dev-shm-usage']});
    const names=await calibrate(browser,native);
    context=await browser.newContext({storageState:await source.context().storageState(),baseURL,locale:'ru-RU'});
    const page=await context.newPage();
    await systemDialog(page);
    const picker=await avatarPicker(native,names);
    try {await body(page,picker);} finally {await native('dismiss');}
  } finally {
    try { await context?.close(); } finally {
      try { await browser?.close(); } finally {
        try { await stop?.(); } finally { await rm(dir,{recursive:true,force:true}); }
      }
    }
  }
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
