import type { Page, TestInfo, WebSocket } from '@playwright/test';

const sent = new Set(['conference_create', 'conference_answer', 'conference_cancel', 'conference_exit', 'conference_reject']);
const received = new Set(['conference_request', 'conference_answer_participant', 'conference_answer_mine',
  'conference_answer_mine_another', 'conference_answer_failed', 'conference_cancel_participant',
  'conference_cancel_mine', 'conference_cancel_mine_another', 'conference_exit_participant',
  'conference_exit_mine', 'conference_failed', 'conference_reject_mine', 'conference_reject_mine_another']);

export function conferenceSignal(payload: string | Buffer, direction: 'sent' | 'received'): string | undefined {
  if (typeof payload !== 'string') return;
  const name = /^42(?:\/[^,\[\]\s]+,)?\d*\["(conference_[a-z_]+)"(?=,|\])/.exec(payload.slice(0, 200))?.[1];
  return name && (direction === 'sent' ? sent : received).has(name) ? name : undefined;
}

// Diagnostic event names only: never retain wire payloads, URLs, exception arguments or conference IDs.
// Without a conference ID this is a temporal trace, not proof that each notification belongs to this group.
export async function withConferenceSignals<T>(pages: Page[], info: TestInfo,
  run: (capture: () => Promise<void>) => Promise<T>): Promise<T> {
  const start = Date.now();
  const sockets = pages.map(() => 0);
  const events: { actor: number; relativeMs: number; direction: string; event: string }[] = [];
  const detach: (() => void)[] = [];
  let stopped = false;
  const record = (actor: number, direction: string, event: string) => {
    if (!stopped && events.length < 200) events.push({ actor, relativeMs: Date.now() - start, direction, event });
  };
  const stop = () => { if (!stopped) { stopped = true; for (const remove of detach) remove(); } };
  for (const [index, page] of pages.entries()) {
    const socket = (ws: WebSocket) => {
      const url = new URL(ws.url());
      if (!/^\/socket\.io\/?$/.test(url.pathname) || url.searchParams.get('transport') !== 'websocket'
        || !['3', '4'].includes(url.searchParams.get('EIO') ?? '')) return;
      sockets[index]++;
      for (const direction of ['sent', 'received'] as const) {
        const frame = ({ payload }: { payload: string | Buffer }) => {
          const event = conferenceSignal(payload, direction);
          if (event) record(index + 1, direction, event);
        };
        if (direction === 'sent') {
          ws.on('framesent', frame);
          detach.push(() => ws.off('framesent', frame));
        } else {
          ws.on('framereceived', frame);
          detach.push(() => ws.off('framereceived', frame));
        }
      }
    };
    const consoleEvent = (message: import('@playwright/test').ConsoleMessage) => {
      const text = message.text();
      for (const [type, prefix, event] of [
        ['error', 'Conference rendering failed, error: ', 'render-failed'],
        ['error', 'Media conference creation failed, error: ', 'media-init-failed'],
        ['debug', 'handleOutgoingConferenceStart, ', 'outgoing-answer-handler'],
        ['debug', 'openConferenceView, ', 'open-conference-view'],
      ]) if (message.type() === type && text.startsWith(prefix)) record(index + 1, 'console', event);
    };
    page.on('websocket', socket);
    page.on('console', consoleEvent);
    detach.push(() => { page.off('websocket', socket); page.off('console', consoleEvent); });
  }
  try {
    return await run(async () => {
      stop(); // Freeze before cleanup emits its own exit/cancel commands.
      try { await info.attach('conference-signal-names', { contentType: 'application/json',
        body: JSON.stringify({ sockets, limitReached: events.length === 200, events }) }); }
      catch { /* The original product failure remains authoritative. */ }
    });
  } finally { stop(); }
}
