import type { BrowserId } from './browsers';
import { setupId, type RunPair } from './planning';
import { browserCheckbox, type PairOutcome } from './saved-run-result';

// The caller binds archived observations to the target before aggregation.
// This includes source and environment applicability, and the time of the pair
// observation (the operation's recorded finish for an interrupted or absent attempt).
export type PairEvidence = {
  id: string;
  browser: BrowserId;
  operationId: string;
  outcome: PairOutcome;
  applicable: boolean;
  artifact: string;
  finishedAt: string;
};

export type CoverageSummary = {
  expected: number;
  passed: number;
  missing: RunPair[];
  unresolved: RunPair[];
  complete: boolean;
};

type LatestObservation = Pick<PairEvidence, 'outcome' | 'applicable'> & { time: number; conflict: boolean };
const pairKey = (id: string, browser: BrowserId) => `${id}:${browser}`;

function utcTime(value: string): number {
  const match = /^((?:\d{4}|[+-]\d{6})-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,3}))?(?:Z|\+00:00)$/.exec(value);
  if (!match) return NaN;
  const [, seconds, fraction = ''] = match;
  const canonical = `${seconds}.${fraction.padEnd(3, '0')}Z`;
  const time = Date.parse(canonical);
  return Number.isFinite(time) && new Date(time).toISOString() === canonical ? time : NaN;
}

export function summarizeCoverage(expected: readonly RunPair[], evidence: readonly PairEvidence[]): CoverageSummary {
  // Undefined denotes no observation. Null denotes an observation whose place
  // in the chronology cannot be established.
  const latest = new Map<string, LatestObservation | null | undefined>();
  for (const { id, project } of expected) {
    if (id === setupId) throw Error(`Пара подготовки ${id}/${project} попала в продуктовый план.`);
    const key = pairKey(id, project);
    if (latest.has(key)) throw Error(`Повтор ожидаемой продуктовой пары ${id}/${project}.`);
    latest.set(key, undefined);
  }
  for (const { id, browser, outcome, applicable, finishedAt } of evidence) {
    const key = pairKey(id, browser);
    if (!latest.has(key)) continue;
    const previous = latest.get(key);
    if (previous === null) continue;
    const time = utcTime(finishedAt);
    if (!Number.isFinite(time)) {
      latest.set(key, null);
    } else if (!previous || time > previous.time) {
      latest.set(key, { time, outcome, applicable, conflict: false });
    } else if (time === previous.time && (outcome !== previous.outcome || applicable !== previous.applicable)) {
      previous.conflict = true;
    }
  }

  const missing: RunPair[] = [];
  const unresolved: RunPair[] = [];
  let passed = 0;
  for (const pair of expected) {
    const observation = latest.get(pairKey(pair.id, pair.project));
    if (observation === undefined) missing.push(pair);
    else if (observation && !observation.conflict && browserCheckbox(observation.outcome, observation.applicable) === true) passed++;
    else unresolved.push(pair);
  }
  return { expected: expected.length, passed, missing, unresolved,
    complete: expected.length > 0 && passed === expected.length && missing.length === 0 && unresolved.length === 0 };
}
