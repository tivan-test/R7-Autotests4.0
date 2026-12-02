import { expect, type Page } from '@playwright/test';
import type { PeerChat } from '../chat';
import { expectOfficeCaption } from '../collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { loadedHistory } from './loaded-history';

export async function activeRoom(chat: PeerChat) {
  await expect(chat.chat).toHaveAttribute('data-state', 'active');
  const room = await chat.page.evaluate(() => {
    const route = history.state?.__tempLocation?.pathname ?? location.pathname;
    const match = /^\/chats\/roomId\/([^/?#]+)\/?$/i.exec(route);
    return match ? decodeURIComponent(match[1]) : null;
  });
  if (!room) throw Error('Маршрут активного личного чата не подтвердил roomID.');
  return room;
}

export function observeDraftMessages(page: Page) {
  let room = '', filename: string | undefined;
  type Signal = { user: string; server?: string };
  const sends = new Map<string, Signal>();
  page.on('websocket', socket => {
    function capture(payload: string | Buffer, outgoing: boolean) {
      if (!room || typeof payload !== 'string') return;
      const prefix = /^42(?:\/[^,]+,)?\d*(?=\[)/.exec(payload);
      if (!prefix) return;
      let event: unknown;
      try { event = JSON.parse(payload.slice(prefix[0].length)); } catch { return; }
      if (!Array.isArray(event) || event[0] !== (outgoing ? 'sendMessage' : 'newmessage')) return;
      const data = event[1];
      if (!data || data.roomID !== room || typeof data.localID !== 'string' || !data.localID ||
          typeof data.userID !== 'string' || !data.userID) return;
      if (outgoing) {
        const file = data.file?.file ?? data.file;
        if (filename ? ![data.r7Document?.name,file?.originalName,file?.name].includes(filename) :
            data.type !== 1 || !!data.r7Document || !!data.file) return;
        sends.set(data.localID, {user:data.userID});
      } else {
        const own = sends.get(data.localID);
        if (own?.user === data.userID && typeof data._id === 'string' && /^[\w-]+$/.test(data._id) && data._id !== data.localID) own!.server = data._id;
      }
    }
    socket.on('framesent', event => capture(event.payload,true));
    socket.on('framereceived', event => capture(event.payload,false));
  });
  return {
    start(roomId: string, file?: string) { room = roomId; filename = file; },
    count() { return sends.size; },
    signals() { return [...sends].map(([localID, item])=>({ localID, serverId:item.server })); },
  };
}

type Echo = { localID: string; serverId?: string };

export async function cleanConfirmedMessages(read: () => Echo[], remove: (id: string) => Promise<void>, errors: unknown[]) {
  try {
    await expect.poll(() => read().every(item => !!item.serverId), { timeout: 2200,
      message:'Подтверждения отправок в окне адресной очистки' }).toBe(true);
  } catch { /* Keep processing each confirmed ID when some echoes are missing. */ }
  const captured = new Set(read().map(item=>item.localID));
  const handled = new Set<string>();
  for (;;) {
    const next = read().find(item=>captured.has(item.localID) && item.serverId && !handled.has(item.serverId));
    if (!next?.serverId) break;
    const id = next.serverId;
    handled.add(id);
    try { await remove(id); }
    catch (error) { errors.push(Error('Не удалось удалить подтверждённое сообщение '+id+': '+String(error))); }
  }
  const missing=read().filter(item=>captured.has(item.localID) && !item.serverId).map(item=>item.localID);
  if (missing.length) errors.push(Error('Не получено подтверждение server ID для localID: '+missing.join(', ')));
  return handled;
}

export async function returnToChat(chat: PeerChat) {
  if (await chat.chat.getAttribute('data-state') !== 'active') await chat.chat.click();
  await expect(chat.chat).toHaveAttribute('data-state','active');
  await loadedHistory(chat);
}

export async function removeDraftMessage(chat: PeerChat, id: string, prior: string[], value: { filename: string } | { text: string }) {
  expect(prior).not.toContain(id);
  if (!/^[\w-]+$/.test(id)) throw Error('Некорректный ID сообщения для очистки.');
  const escaped = id.replace(/^([0-9])/, (_, digit: string) => '\\3' + digit + ' ');
  // Техдолг: #VALUE; проверен: уникален и работает; ID сообщения, подтверждённого в активном чате.
  const row = chat.history.getByTestId('message-bubble-wrapper').and(chat.page.locator(`#${escaped}`));
  await expect(chat.chat).toHaveAttribute('data-state','active');
  await expect(row).toHaveClass(/\boutgoing__/);
  if ('filename' in value) {
    await expect(row).toHaveAttribute('data-option',/^(file|r7-document)$/);
    await expect(row.getByText(value.filename,{exact:true})).toBeVisible();
  } else {
    await expectOfficeCaption(row,value.text);
    await expect(row).toHaveAttribute('data-option','text');
  }
  const menu = chat.page.getByTestId('context-menu').filter({visible:true});
  const modal = chat.page.getByTestId('modal').filter({hasText:/удалить это сообщение/i});
  try {
    await row.getByTestId('message-bubble').click({button:'right'});
    await menu.getByText('Удалить',{exact:true}).click();
    const both = modal.getByText('Удалить для всех',{exact:true});
    const checkbox = modal.getByRole('checkbox',{includeHidden:true});
    await expect(both).toBeVisible();
    if (!await checkbox.isChecked()) await both.click();
    await expect(checkbox).toBeChecked();
    await modal.getByRole('button',{name:/^да$/i}).click();
    await expect(row).toHaveCount(0);
  } finally { if (await modal.isVisible() || await menu.isVisible()) await chat.page.keyboard.press('Escape'); }
}
