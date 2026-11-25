import { type Page } from '@playwright/test';

// Observe the authenticated chat socket during navigation, before the picker is opened.
export function observeMessageCount(page: Page) {
  let live = false, sent = 0;
  page.on('websocket',socket => {
    if (!new URL(socket.url()).pathname.includes('socket.io')) return;
    socket.on('framereceived', ({payload}) => {
      if (typeof payload === 'string' && /^(?:0\{|40|42)/.test(payload)) live = true;
    });
    socket.on('framesent', ({payload}) => {
      if (typeof payload !== 'string') return;
      const prefix = /^42(?:\/[^,]+,)?\d*(?=\[)/.exec(payload);
      if (!prefix) return;
      try {
        const [name] = JSON.parse(payload.slice(prefix[0].length));
        if (name === 'sendMessage') sent++;
      } catch { /* Ignore non-event frames. */ }
    });
  });
  return { live:() => live, sent:() => sent };
}
