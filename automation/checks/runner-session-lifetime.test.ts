import { expect, test } from 'bun:test';
import { ensureSessionLifetime, sessionRemainingMs } from '../runner/session-lifetime';

const origin = 'https://teamtest.r7-office.ru:3446';
const now = 1_800_000_000_000;
const state = (seconds: number, extra = {}) => ({ cookies: [{ name: 'team-at', value: 'fixture',
  domain: 'teamtest.r7-office.ru', path: '/', secure: true, expires: now / 1000 + seconds, ...extra }], origins: [] });

test('expired, absent, malformed and unrelated cookies cannot authorize a long product phase', () => {
  expect(sessionRemainingMs(state(900), origin, now)).toBe(900_000);
  expect(sessionRemainingMs(state(-1), origin, now)).toBe(0);
  expect(sessionRemainingMs({ cookies: [] }, origin, now)).toBe(0);
  expect(sessionRemainingMs(null, origin, now)).toBe(0);
  for (const extra of [{ domain: 'fake-teamtest.r7-office.ru' }, { path: '/other' }, { expires: -1 }, { expires: 'later' }])
    expect(sessionRemainingMs(state(900, extra), origin, now)).toBe(0);
  expect(sessionRemainingMs(state(900, { domain: '.r7-office.ru' }), origin, now)).toBe(900_000);
  expect(sessionRemainingMs(state(900), origin.replace('https:', 'http:'), now)).toBe(0);
});

test('the coordinator renews a near-expiring state and refuses an insufficient replacement', async () => {
  let saved = state(659), renewals = 0;
  const io = { read: () => saved, renew: async () => { renewals++; saved = state(900); }, now: () => now };
  expect(await ensureSessionLifetime(origin, io)).toBe(true);
  expect(renewals).toBe(1);
  expect(await ensureSessionLifetime(origin, io)).toBe(false);
  expect(renewals).toBe(1);
  saved = state(1);
  await expect(ensureSessionLifetime(origin, { ...io, renew: async () => { saved = state(30); } })).rejects.toThrow('сессии');
});

test('healthy cookie needs a protected probe on return to a profile', async () => {
  let saved = state(900);
  let probes = 0;
  let renewals = 0;
  const io = {
    now: () => now,
    read: () => saved,
    verify: async () => ++probes > 1,
    renew: async () => { renewals++; saved = state(900); },
  };
  expect(await ensureSessionLifetime(origin, io)).toBe(true);
  expect(await ensureSessionLifetime(origin, io)).toBe(false);
  expect({ probes, renewals }).toEqual({ probes: 2, renewals: 1 });
});
