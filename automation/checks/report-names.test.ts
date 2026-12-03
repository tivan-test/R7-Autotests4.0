import { expect, test } from 'bun:test';
import { prepareAgentReportName, savedAgentReportName, type AgentReportNaming } from '../campaign/report-name';
import { runReportName, walkReportName } from '../runner/report-name';

const start = '2026-12-03T10:00:00.000Z';
const finish = '2026-12-03T11:00:59.999Z';

test('completed report titles contain only the Moscow date and actual start/end minutes', () => {
  expect(runReportName(start, finish)).toBe('03.12.2026 13:00-14:00');
  expect(walkReportName(start, finish)).toBe('Обход 03.12.2026 13:00-14:00');
  expect(runReportName('2026-12-03T13:00:00+03:00', '2026-12-03T14:00:00+03:00'))
    .toBe('03.12.2026 13:00-14:00');
  expect(runReportName(start, start)).toBe('03.12.2026 13:00-13:00');
});

test('dates change at Moscow midnight, including month and year boundaries', () => {
  expect(runReportName('2026-12-03T20:50:00Z', '2026-12-03T21:10:00Z'))
    .toBe('03.12.2026 23:50-04.12.2026 00:10');
  expect(runReportName('2026-12-03T21:05:00Z', '2026-12-03T21:10:00Z'))
    .toBe('04.12.2026 00:05-00:10');
  expect(runReportName('2026-12-31T20:50:00Z', '2026-12-31T21:10:00Z'))
    .toBe('31.12.2026 23:50-01.01.2027 00:10');
});

test('missing, invalid or reversed completion times cannot produce a completed title', () => {
  for (const [from, to] of [[start, ''], ['', finish], [start, 'invalid'], [finish, start]])
    expect(() => runReportName(from, to)).toThrow('фактические начало и окончание');
});

test('new agent report preserves its completed period through delayed publication and lost-response retry', () => {
  const wave: AgentReportNaming = { waveId: 7, startedAt: start, agent: { sent: false } };
  prepareAgentReportName(wave, finish);
  expect(savedAgentReportName('private-campaign', wave)).toBe('Обход 03.12.2026 13:00-14:00');
  expect(wave.agentFinishedAt).toBe(finish);
  // A known denied write may be retried later, but that is not a new walk.
  prepareAgentReportName(wave, '2026-12-04T11:00:00Z');
  expect(wave.agentFinishedAt).toBe(finish);
  expect(savedAgentReportName('private-campaign', wave)).toBe('Обход 03.12.2026 13:00-14:00');
  wave.agent!.sent = true;
  const saved = structuredClone(wave);
  prepareAgentReportName(wave, '2026-12-05T11:00:00Z');
  expect(wave).toEqual(saved);
});

test('previously sent agent reports keep their historical title without fabricating missing timestamps', () => {
  const wave: AgentReportNaming = { waveId: 7, agent: { sent: true } };
  const saved = structuredClone(wave);
  prepareAgentReportName(wave, finish);
  expect(savedAgentReportName('fixture', wave)).toBe('Автоматизация · fixture · волна 7');
  expect(wave).toEqual(saved);
  const unsent: AgentReportNaming = { waveId: 8 };
  expect(() => prepareAgentReportName(unsent, finish)).toThrow('Не сохранено начало обхода');
  expect(unsent).toEqual({ waveId: 8 });
});
