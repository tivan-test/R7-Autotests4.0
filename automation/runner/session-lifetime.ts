export const SESSION_RESERVE_MS = 11 * 60_000;
export const PRODUCT_PHASE_MS = 10 * 60_000;
// The stand's gateway cookie expires before the longer corporate/session cookies.
// A worker must not start with a snapshot that expires during its bounded phase.
export function sessionRemainingMs(state: unknown, origin: string, now = Date.now()): number {
  const url = new URL(origin);
  const cookies = (state as { cookies?: unknown[] } | null)?.cookies;
  if (!Array.isArray(cookies)) return 0;
  const deadlines: number[] = [];
  for (const value of cookies) {
    if (!value || typeof value !== 'object') continue;
    const cookie = value as Record<string, unknown>;
    if (cookie.name !== 'team-at' || typeof cookie.domain !== 'string' || cookie.path !== '/' ||
        (cookie.secure && url.protocol !== 'https:')) continue;
    const domain = cookie.domain.toLowerCase();
    if (domain.startsWith('.') ? url.hostname !== domain.slice(1) && !url.hostname.endsWith(domain) : url.hostname !== domain) continue;
    if (typeof cookie.expires !== 'number' || !Number.isFinite(cookie.expires) || cookie.expires <= 0) return 0;
    deadlines.push(cookie.expires * 1000);
  }
  return deadlines.length ? Math.max(0, Math.min(...deadlines) - now) : 0;
}
export async function ensureSessionLifetime(origin: string, io: {
  read(): unknown; verify?(): Promise<boolean>; renew(): Promise<void>; now?(): number;
}): Promise<boolean> {
  const remaining = () => sessionRemainingMs(io.read(), origin, io.now?.() ?? Date.now());
  if (remaining() > SESSION_RESERVE_MS) {
    if (!io.verify || (await io.verify() && remaining() > SESSION_RESERVE_MS)) return false;
  }
  await io.renew();
  if (remaining() <= SESSION_RESERVE_MS) throw Error('Недостаточный срок сессии для следующего теста.');
  return true;
}
