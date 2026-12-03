import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import type { PeerChat } from '../../tests/web-pc/fixtures/chat';
import { messageIds, readHistory } from '../../tests/web-pc/fixtures/chat-dialogs/empty-draft';

import { readLatestHistory as readBaseline, lastMessageForRoom, openPeerChatAtLatest, openChatAtLatest } from '../../tests/web-pc/fixtures/chat-dialogs/latest-history';

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  test(`HISTORY-BASELINE ${engine}: wait for the confirmed final message without hiding a new sticker`, async () => {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage();
      await page.setContent('<section data-testid="chat-item"><span data-testid="message-preview-text">preview</span></section><main data-testid="chat-main"><div data-testid="messages-list" style="min-height:80px"></div></main>');
      const chat = { page, chat: page.getByTestId('chat-item'), history: page.getByTestId('messages-list') } as PeerChat;
      const render = (ids: string[]) => chat.history.evaluate((list, ids) => {
        list.replaceChildren(...ids.map(id => {
          const row = document.createElement('div'); row.dataset.testid = 'message-bubble-wrapper'; row.id = id; row.textContent = 'line'; return row;
        }));
      }, ids);
      await render(['old-a', 'old-b']);
      // A stale populated window with no loading/down indicators cannot finish baseline preparation.
      let complete = false;
      const pending = readBaseline(chat, 'new-d').then(ids => { complete = true; return ids; });
      // A real page round trip after the initial reader has observed the stale window.
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="messages-list"] [id]').length === 2);
      await new Promise(resolve => setTimeout(resolve, 150));
      expect(complete).toBe(false);
      await render(['new-c', 'new-d']);
      const before = await pending;
      expect(before).toEqual(['new-c', 'new-d']);
      const after = await readHistory(chat);
      expect(after.slice(-before.length)).toEqual(before);
      await render(['new-c', 'new-d', 'new-sticker']);
      expect((await readHistory(chat)).slice(-before.length)).not.toEqual(before);
      await render([]);
      expect(await readBaseline(chat, null)).toEqual([]);
      expect(await messageIds(chat)).toEqual([]);
    } finally { await browser.close(); }
  });
}

test('HISTORY-BASELINE selects only the exact private room and rejects absent, ambiguous or malformed last messages', () => {
  const reply = (list: unknown[]) => ({ data: { list } });
  const target = {chatType:1, roomID:'private-room', lastMessage:{messageId:'latest'}};
  expect(lastMessageForRoom([reply([{...target,roomID:'other'}, {...target,chatType:3}]),reply([target])], 'private-room')).toBe('latest');
  expect(lastMessageForRoom([reply([{...target,lastMessage:null}])], 'private-room')).toBeNull();
  for (const pages of [[],[null],[reply([])],[reply([target,target])],[reply([{...target,lastMessage:undefined}])],[reply([{...target,lastMessage:{}}])],[reply([{...target,lastMessage:{messageId:''}}])]]) {
    expect(() => lastMessageForRoom(pages,'private-room')).toThrow();
  }
});

test('HISTORY-BASELINE waits for a delayed UI page and never returns rows captured under a loading mask', async () => {
  const previousName = process.env.R7_USER2_FULL_NAME;
  process.env.R7_USER2_FULL_NAME = 'Synthetic peer';
  let requested!: () => void, release!: () => void;
  const pageTwoRequested = new Promise<void>(resolve => { requested = resolve; });
  const pageTwoReleased = new Promise<void>(resolve => { release = resolve; });
  const room = '1-synthetic-room';
  const reply = (list: unknown[]) => Response.json({data:{list}});
  const server = Bun.serve({hostname:'127.0.0.1',port:0,async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/api/v2/user/history/1') return reply([]);
    if (path === '/api/v2/user/history/2') {
      requested(); await pageTwoReleased;
      return reply([{chatType:1,roomID:room,lastMessage:{messageId:'latest'}}]);
    }
    if (path !== '/chats') return new Response('',{status:404});
    return new Response(`<div data-testid="chats-list"><div data-testid="chat-item"><span data-testid="chat-name"><span>Synthetic peer</span></span><i data-testid="chat-details" class="contact-private"></i></div></div><main data-testid="chat-main"><div contenteditable data-testid="chat-keyboard-input" style="min-height:20px"></div><div style="min-height:80px" data-testid="messages-list"><div id="latest" data-testid="message-bubble-wrapper">line</div></div></main><script>
      fetch('/api/v2/user/history/1').then(r=>r.json()).then(()=>fetch('/api/v2/user/history/2'));
      document.querySelector('[data-testid=chat-item]').onclick = e => {
        e.currentTarget.dataset.state='active'; history.pushState({__tempLocation:{pathname:'/chats/roomId/${room}'}},'','/chats'); };
    </script>`,{headers:{'content-type':'text/html'}});
  }});
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({baseURL:server.url.origin});
    let complete = false;
    const pending = openPeerChatAtLatest(page,server.url.origin).then(result => { complete=true; return result; });
    await pageTwoRequested;
    await page.waitForFunction(() => document.querySelector('[data-testid="chat-item"]')?.getAttribute('data-state') === 'active');
    await new Promise(resolve => setTimeout(resolve,150));
    expect(complete).toBe(false);
    release();
    const {chat,before} = await pending;
    expect(before).toEqual(['latest']);
    await chat.history.evaluate(list => { list.setAttribute('class','loading__sample'); });
    const obsolete = readBaseline(chat,'latest').then(ids=>({ok:true,ids}),()=>({ok:false,ids:[]}));
    await new Promise(resolve => setTimeout(resolve,150));
    await chat.history.evaluate(list => { list.setAttribute('class',''); list.querySelector('[id]')!.id='different'; });
    expect((await obsolete).ok).toBe(false);
  } finally {
    release(); await browser.close(); await server.stop(true);
    if (previousName === undefined) delete process.env.R7_USER2_FULL_NAME;
    else process.env.R7_USER2_FULL_NAME = previousName;
  }
}, 15_000);

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  test(`HISTORY-PREPARE ${engine}: receives the fresh exact ID and cannot bypass final history validation`, async () => {
    let revealed = 'latest';
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
      if (new URL(request.url).pathname === '/api/v2/user/history/1') {
        return Response.json({ data: { list: [{ chatType: 1, roomID: '1-synthetic', lastMessage: { messageId: 'latest' } }] } });
      }
      return new Response(`<section data-testid="chat-item" data-state="active">Synthetic peer</section>
        <main data-testid="chat-main"><div data-testid="messages-list" style="min-height:80px"><div data-testid="message-bubble-wrapper" id="obsolete">old window</div></div></main>
        <button onclick="document.querySelector('[data-testid=message-bubble-wrapper]').id='${revealed}'">Reveal</button>
        <script>history.replaceState({__tempLocation:{pathname:'/chats/roomId/1-synthetic'}},'','/chats');fetch('/api/v2/user/history/1');</script>`,
      { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }});
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage();
      for (revealed of ['latest', 'wrong']) {
        let prepared = 0;
        const result = await openChatAtLatest(page, server.url.origin, async () => {
          await page.goto(server.url.origin + '/chats');
          return { page, chat: page.getByTestId('chat-item'), history: page.getByTestId('messages-list') } as PeerChat;
        }, async (chat, lastId) => {
          expect(lastId).toBe('latest');
          expect(await messageIds(chat)).toEqual(['obsolete']);
          await page.getByRole('button', { name: 'Reveal', exact: true }).click();
          prepared++;
        }).catch(error => error);
        expect(prepared).toBe(1);
        if (revealed === 'latest') expect(result.before).toEqual(['latest']);
        else expect(result).toBeInstanceOf(Error);
      }
    } finally { await browser.close(); await server.stop(true); }
  }, 20_000);
}
