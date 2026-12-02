import type { Page } from '@playwright/test';

// R7DocumentUploadService and the message builder preserve the created document identity on sendMessage.
export function fileSends(page: Page) {
  type Signal = { localID: string; roomID: string; userID: string; fileId: string; serverId?: string };
  const sent = new Map<string, Signal>();
  page.on('websocket', socket => {
    function capture(payload: string | Buffer, outgoing: boolean) {
      if (typeof payload !== 'string') return;
      const prefix = /^42(?:\/[^,]+,)?\d*(?=\[)/.exec(payload);
      if (!prefix) return;
      let event: unknown;
      try { event = JSON.parse(payload.slice(prefix[0].length)); } catch { return; }
      if (!Array.isArray(event) || event[0] !== (outgoing ? 'sendMessage' : 'newmessage')) return;
      const data = event[1];
      if (!data || ![data.localID, data.roomID, data.userID].every(id => typeof id === 'string' && id.length)) return;
      if (outgoing) {
        const file = data.r7Document;
        if (!file || !['string', 'number'].includes(typeof file.id)) return;
        sent.set(data.localID, { localID: data.localID, roomID: data.roomID, userID: data.userID, fileId: String(file.id) });
      } else {
        const original = sent.get(data.localID);
        if (original && original.roomID === data.roomID && original.userID === data.userID && data._id !== data.localID &&
          typeof data._id === 'string' && /^[\w-]+$/.test(data._id)) original.serverId = data._id;
      }
    }
    socket.on('framesent', frame => capture(frame.payload, true));
    socket.on('framereceived', frame => capture(frame.payload, false));
  });
  return (fileId: string) => [...sent.values()].filter(signal => signal.fileId === fileId);
}
