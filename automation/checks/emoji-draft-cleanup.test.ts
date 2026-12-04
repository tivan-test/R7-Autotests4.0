import { expect, test } from 'bun:test';
import { chromium, firefox, webkit, type TestInfo } from '@playwright/test';
import { withEmojiDraft } from '../../tests/web-pc/fixtures/chat-map/emoji-draft';

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  test(`EMOJI-CLEANUP ${engine}: close the panel and clear only the owned draft`, async () => {
    const previousName = process.env.R7_USER2_FULL_NAME;
    process.env.R7_USER2_FULL_NAME = 'Synthetic peer';
    let inertDismiss = false;
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch() {
      return new Response(`<section data-testid="chats-list"><div data-testid="chat-item" onclick="this.dataset.state='active'">
        <span data-testid="chat-name">Synthetic peer</span><i data-testid="chat-details" class="contact-private"></i></div></section>
        <main data-testid="chat-main"><div data-testid="messages-list" style="width:700px;height:200px;background:#eee"></div>
        <div contenteditable data-testid="chat-keyboard-input" style="width:700px;min-height:40px"></div>
        <button data-testid="chat-keyboard-sticker-button">Open</button></main>
        <aside class="root__aH6Fj" style="display:none"><div data-testid="tabs"><button data-testid="tabs-tab" data-state="active">Смайлики</button><button data-testid="tabs-tab">Стикеры</button></div><button id="emoji">😀</button></aside>
        <script>const panel=document.querySelector('aside'),input=document.querySelector('[contenteditable]');
        document.querySelector('[data-testid=chat-keyboard-sticker-button]').onclick=()=>panel.style.display='block';
        document.querySelector('#emoji').onclick=()=>input.textContent='😀';
        document.querySelector('[data-testid=messages-list]').addEventListener('click',()=>{if(!${inertDismiss})panel.style.display='none'});</script>`,
      { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }});
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage({ baseURL: server.url.origin });
      const attached: { name: string; message: string; only: boolean }[] = [];
      const testInfo = { attach: async (name: string, options: { body: string }) => {
        attached.push({ name, ...JSON.parse(options.body) });
      } } as unknown as TestInfo;
      const cases = [{ foreign: false, inert: false }, { foreign: true, inert: false }, { foreign: false, inert: true },
        ...(engine === 'chromium' ? [{ foreign: true, inert: true }] : [])];
      for (const mode of cases) {
        inertDismiss = mode.inert;
        const result = await withEmojiDraft(page, testInfo, '', async f => {
          await f.choose('😀');
          if (mode.foreign) await f.chat.input.fill('Unrelated text');
        }).then(() => null, error => error);
        expect(await page.locator('aside').isVisible()).toBe(mode.inert);
        expect(await page.getByTestId('chat-keyboard-input').textContent()).toBe(mode.foreign ? 'Unrelated text' : '');
        if (mode.foreign || mode.inert) expect(result).toBeInstanceOf(Error);
        else expect(result).toBeNull();
        if (mode.foreign && mode.inert) {
          expect(result).toBeInstanceOf(AggregateError);
          expect(result.errors).toHaveLength(2);
        }
      }
      expect(attached).toHaveLength(cases.length - 1);
      expect(attached.every(item => item.name === 'r7-cleanup-failure' && item.only && item.message.length > 0)).toBe(true);
    } finally {
      await browser.close(); await server.stop(true);
      if (previousName === undefined) delete process.env.R7_USER2_FULL_NAME;
      else process.env.R7_USER2_FULL_NAME = previousName;
    }
  }, 30_000);
}
