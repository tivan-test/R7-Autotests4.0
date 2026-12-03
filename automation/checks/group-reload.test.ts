import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { reloadCreatedGroup, createdGroupInfo } from '../../tests/web-pc/fixtures/creation-options/reload-created-group';

for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  test(`GROUP-RELOAD ${engine}: restore only the exact owned room after a masked route reload`, async () => {
    let correctMarker = true;
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch() {
      return new Response(`<div data-testid="chats-list">
        <button data-testid="chat-item"><span data-testid="chat-name"><span>Owned group</span></span></button>
        <button data-testid="chat-item"><span data-testid="chat-name"><span>Owned group neighbor</span></span></button>
        </div><main data-testid="chat-main"><p>Выберите чат для начала общения!</p></main>
        <aside data-testid="chat-info-panel" hidden><div data-testid="chat-info-panel-room-info">Owned group</div><p>${correctMarker ? 'owned-random-marker' : 'different-marker'}</p><p>Вы создатель этой группы</p></aside>
        <script>
          window.opened=[];
          document.querySelectorAll('[data-testid=chat-item]').forEach(tile=>tile.onclick=()=>{
            const name=tile.textContent.trim();window.opened.push(name);tile.dataset.state='active';
            document.querySelector('main').innerHTML='<h1 class="heading__name">'+name+'</h1><div contenteditable data-testid="chat-keyboard-input">editor</div><button class="js-info-panel-switch">info</button>';
            document.querySelector('.js-info-panel-switch').onclick=()=>document.querySelector('aside').hidden=false;
            history.replaceState({maskedRoom:name},'','/chats');
          });
        </script>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }});
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      await page.goto(server.url.origin + '/chats');
      await page.getByTestId('chat-item').first().click();
      const panel = await reloadCreatedGroup(page, 'Owned group', 'owned-random-marker');
      expect(await panel.isVisible()).toBe(true);
      expect(await page.evaluate(() => performance.getEntriesByType('navigation').map(x => (x as PerformanceNavigationTiming).type))).toEqual(['reload']);
      expect(await page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual(['Owned group']);
      // The exact name alone never authorizes acting on a different resource after reload.
      correctMarker = false;
      const failed = await reloadCreatedGroup(page, 'Owned group', 'owned-random-marker').catch(error => error);
      expect(failed).toBeInstanceOf(Error);
      expect(await page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual(['Owned group']);
    } finally { await browser.close(); await server.stop(true); }
  }, 20_000);
}

for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  test(`GROUP-DETAILS ${engine}: close the existing drawer before opening the owned member list`, async () => {
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      await page.setContent(`<aside data-testid="chat-info-panel" style="position:fixed;right:0;top:0;width:300px;height:300px;background:white">
        <div data-testid="chat-info-panel-room-info">Owned group</div>
        <button data-testid="action-button-open-room-members" onclick="window.opens++;document.querySelector('[data-testid=info-panel-details]').hidden=false">Members</button>
        </aside><aside data-testid="info-panel-details" style="position:fixed;right:0;top:0;width:300px;height:300px;background:gray">
        <button data-testid="info-panel-details-close-btn" onclick="window.closes++;if(!window.blockClose)this.closest('aside').hidden=true">Back</button>
        <span data-testid="info-panel-details-title">Members</span></aside>
        <script>window.opens=1;window.closes=0;window.blockClose=false;</script>`);
      const panel = await createdGroupInfo(page, 'Owned group');
      await panel.getByTestId('action-button-open-room-members').click({ timeout: 500 });
      expect(await page.evaluate(() => (window as unknown as { opens: number; closes: number }).opens)).toBe(2);
      expect(await page.evaluate(() => (window as unknown as { closes: number }).closes)).toBe(1);
      // An inert Back cannot grant access to the underlay or silently skip verification.
      await page.evaluate(() => { (window as unknown as { blockClose: boolean }).blockClose = true; });
      expect(await createdGroupInfo(page, 'Owned group').catch(error => error)).toBeInstanceOf(Error);
      expect(await page.getByTestId('info-panel-details').isVisible()).toBe(true);
    } finally { await browser.close(); }
  }, 15_000);
}
