import { expect, type Locator, type Page } from '@playwright/test';
import { type PeerChat } from '../chat';

type Signal = { localID: string; roomID: string; userID: string; _id?: string };
type Pending = { sent: Set<string>; received: Set<string>; remember(id: string): void };
type Binding = { signal: Signal; attempt: Pending };

export function observeOwnSends(page: Page) {
  let active: Pending | undefined;
  const bindings = new Map<string,Binding>();
  // Socket.IO serialises sendMessage and newmessage as events in Engine.IO message frames.
  function capture(payload: string | Buffer, direction: 'sent' | 'echoed') {
    if (typeof payload !== 'string' || !payload.startsWith('42')) return;
    const prefix = /^42(?:\/[^,]+,)?\d*(?=\[)/.exec(payload);
    if (!prefix) return;
    let event: unknown;
    try { event = JSON.parse(payload.slice(prefix[0].length)); } catch { return; }
    if (!Array.isArray(event) || event[0] !== (direction === 'sent' ? 'sendMessage' : 'newmessage')) return;
    const data = event[1];
    if (!data || ![data.localID,data.roomID,data.userID].every(v => typeof v === 'string' && v.length)) return;
    if (direction === 'sent') {
      if (!active || bindings.has(data.localID)) return;
      active.sent.add(data.localID);
      bindings.set(data.localID,{signal:{localID:data.localID,roomID:data.roomID,userID:data.userID}, attempt:active});
      return;
    }
    const match = bindings.get(data.localID);
    if (!match || match.signal.roomID !== data.roomID || match.signal.userID !== data.userID ||
      typeof data._id !== 'string' || !/^[\w-]+$/.test(data._id) || data._id === data.localID) return;
    match.attempt.received.add(data.localID);
    match.attempt.remember(data._id);
  }
  page.on('websocket',socket => {
    socket.on('framesent',frame => capture(frame.payload,'sent'));
    socket.on('framereceived',frame => capture(frame.payload,'echoed'));
  });
  return async (action: () => Promise<void>, remember: (id: string) => void) => {
    if (active) throw Error('Другая отправка ещё ожидает подтверждения.');
    const attempt: Pending = {sent:new Set(),received:new Set(),remember};
    active = attempt;
    try {
      await action();
      await expect.poll(() => attempt.sent.size > 0 && attempt.received.size === attempt.sent.size, {
        message: 'Ожидается серверное подтверждение каждой собственной отправки.'
      }).toBe(true);
      expect(attempt.sent.size,'Одно действие породило ровно одну отправку').toBe(1);
    } finally { active = undefined; }
  };
}

export function confirmedMessage(chat: PeerChat, send: ReturnType<typeof observeOwnSends>) {
  const ids = new Set<string>();
  function row(history: Locator, id?: string) {
    if (!id) {
      if (ids.size !== 1) throw Error('Для проверки требуется единственный подтверждённый ID.');
      [id] = ids;
    }
    const escaped = id.replace(/^([0-9])/, (_, digit: string) => '\\3' + digit + ' ');
    // Техдолг: #VALUE; проверен: уникален и работает; MessageTemplateWrapper использует серверный _id.
    return history.getByTestId('message-bubble-wrapper').and(history.page().locator(`#${escaped}`));
  }
  return {
    send: (action: () => Promise<void>) => send(action,value => { ids.add(value); }),
    async identify() {
      const sent = row(chat.history);
      await expect(sent).toBeVisible();
      await expect(sent).toHaveClass(/\boutgoing__/);
      return sent;
    },
    incoming: row,
    async cleanup() {
      for (const id of ids) {
        const sent = row(chat.history,id);
        await expect(sent).toHaveClass(/\boutgoing__/);
        await sent.getByTestId('message-bubble').click({ button:'right' });
        const menu = chat.page.getByTestId('context-menu').filter({ visible:true });
        await menu.getByText('Удалить',{ exact:true }).click();
        const modal = chat.page.getByTestId('modal').filter({ hasText:/удалить это сообщение/i });
        const both = modal.getByText('Удалить для всех',{ exact:true });
        if (await both.isVisible() && !(await modal.getByRole('checkbox',{ includeHidden:true }).isChecked())) await both.click();
        await modal.getByRole('button',{ name:/^да$/i }).click();
        await expect(sent).toHaveCount(0);
      }
    }
  };
}
