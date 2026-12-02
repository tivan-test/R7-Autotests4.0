import { expect, test } from 'bun:test';
import { verifiedSourceSha256 } from '../runner/attempt-source-evidence';
import { summarizeCoverage, type PairEvidence } from '../runner/cross-browser-coverage';
import type { RunPair } from '../runner/planning';
import { classifyPair, readSavedResult, type AttemptV2, type BrowserResultV2, type RunResultV2 } from '../runner/saved-run-result';

const smokeChrome = { id: 'SM-0001', project: 'chrome', file: 'smoke/SM-0001-fixture.spec.ts' } as const;
const smokeFirefox = { ...smokeChrome, project: 'firefox' } as const;
const regressChrome = { id: 'RG-0001', project: 'chrome', file: 'regress/RG-0001-fixture.spec.ts' } as const;
const regressFirefox = { ...regressChrome, project: 'firefox' } as const;
const expected = [smokeChrome, smokeFirefox, regressChrome, regressFirefox];
const setup = { id: 'SM-0000', project: 'chrome', file: 'setup/SM-0000-fixture.setup.ts' } as const;
const firstOperation = 'c0d0d24e-3246-4d35-9b1d-bfc2219f87d2';
const nextOperation = '16b0ae29-456c-4a2d-b0da-82bc764880e0';
const atNine = '2026-11-30T09:00:00.000Z';
const aMinuteLater = '2026-11-30T09:01:00.000Z';

function pass({ id, project: browser }: RunPair): PairEvidence {
  return { id, browser, operationId: firstOperation, artifact: `run_${firstOperation}/result.json`,
    finishedAt: atNine, outcome: 'passed', applicable: true };
}

const fourPasses = expected.map(pass);
const firstPass = fourPasses[0];
const complete = { expected: 4, passed: 4, missing: [], unresolved: [], complete: true };
const firstUnresolved = { expected: 4, passed: 3, missing: [], unresolved: [smokeChrome], complete: false };

function nextObservation(changes: Partial<PairEvidence>): PairEvidence {
  return { ...firstPass, operationId: nextOperation, artifact: `run_${nextOperation}/result.json`,
    finishedAt: aMinuteLater, ...changes };
}

test('coverage requires every current pair', () => {
  const partial = { expected: 4, passed: 1, missing: [smokeFirefox, regressChrome, regressFirefox], unresolved: [], complete: false };
  expect(summarizeCoverage(expected, [firstPass])).toEqual(partial);
  expect(summarizeCoverage(expected, [firstPass, firstPass, { ...firstPass, artifact: 'copy/result.json' }])).toEqual(partial);
  expect(summarizeCoverage(expected, fourPasses)).toEqual(complete);
});

test.each([
  ['failed', true], ['flaky', true], ['blocked', false], ['skipped', false], ['interrupted', false],
  ['not-run', false], ['passed', false],
] as const)('a later %s observation with applicability %s supersedes pass', (outcome, applicable) => {
  const observed = nextObservation({ outcome, applicable });
  expect(summarizeCoverage(expected, [...fourPasses, observed])).toEqual(firstUnresolved);
  expect(summarizeCoverage(expected, [observed, ...fourPasses])).toEqual(firstUnresolved);
});

test.each([
  { outcome: 'failed' }, { applicable: false },
] satisfies Partial<PairEvidence>[])('a same-time contradiction is unresolved in either order (%o)', changes => {
  const conflict = nextObservation({ ...changes, finishedAt: '2026-11-30T09:00:00+00:00' });
  expect(summarizeCoverage(expected, [...fourPasses, conflict])).toEqual(firstUnresolved);
  expect(summarizeCoverage(expected, [conflict, ...fourPasses])).toEqual(firstUnresolved);
});

test('agreeing observations at the same instant count once', () => {
  const agreement = nextObservation({ finishedAt: '2026-11-30T09:00:00+00:00' });
  expect(summarizeCoverage(expected, [agreement, ...fourPasses])).toEqual(complete);
  expect(summarizeCoverage(expected, [...fourPasses, agreement])).toEqual(complete);
});

test('a newer unambiguous observation clears a superseded conflict', () => {
  const oldConflict = { ...firstPass, operationId: 'aa5bd705-b902-4c50-8277-2e5e2034329d', outcome: 'failed' } as const;
  const latestPass = nextObservation({});
  expect(summarizeCoverage(expected, [oldConflict, latestPass, ...fourPasses])).toEqual(complete);
  expect(summarizeCoverage(expected, [oldConflict, ...fourPasses, latestPass])).toEqual(complete);
});

test.each(['no-time', '2026-02-30T09:00:00.000Z', '2026-11-30T09:00:00'])('invalid observation time %s leaves its pair unresolved', finishedAt => {
  const invalid = nextObservation({ finishedAt });
  expect(summarizeCoverage(expected, [invalid, ...fourPasses])).toEqual(firstUnresolved);
  expect(summarizeCoverage(expected, [...fourPasses, invalid])).toEqual(firstUnresolved);
});

test('observed not-run remains distinct from missing, in product plan order', () => {
  const notRun = (pair: RunPair) => ({ ...pass(pair), outcome: 'not-run', applicable: false } as const);
  expect(summarizeCoverage(expected, [notRun(regressChrome), notRun(smokeChrome)])).toEqual({
    expected: 4, passed: 0, missing: [smokeFirefox, regressFirefox], unresolved: [smokeChrome, regressChrome], complete: false,
  });
});

test('setup and unexpected IDs or browsers do not count toward current coverage', () => {
  const outside = [pass(setup), pass({ ...smokeChrome, project: 'chromium' }), pass({ ...smokeChrome, project: 'yandex' }),
    pass({ id: 'SM-0002', project: 'chrome', file: 'smoke/SM-0002-fixture.spec.ts' })];
  expect(summarizeCoverage(expected, outside)).toEqual({ expected: 4, passed: 0, missing: expected, unresolved: [], complete: false });
  expect(summarizeCoverage([], outside)).toEqual({ expected: 0, passed: 0, missing: [], unresolved: [], complete: false });
  expect(() => summarizeCoverage([setup], outside)).toThrow();
});

test('a repeated expected pair is rejected even when its file differs', () => {
  expect(() => summarizeCoverage([...expected, smokeChrome], fourPasses)).toThrow();
  expect(() => summarizeCoverage([...expected, { ...smokeChrome, file: 'smoke/SM-0001-other.spec.ts' }], fourPasses)).toThrow();
});

const sourceSha = 'a'.repeat(64);
const revision = 'b'.repeat(40);
const phase = 'products-0001';
const testId = 'c'.repeat(20) + '-' + 'd'.repeat(20);
const runtime = { runtime: 'docker', os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64', daemonArch: 'x64',
  emulation: false, playwrightVersion: '1.64.1' } as const;

function savedAttempt(status: AttemptV2['status'], retry: number): AttemptV2 {
  const { id, file, project } = smokeChrome;
  const startTime = retry === 0 ? '2026-11-30T08:59:59.990Z' : '2026-11-30T09:00:59.990Z';
  return { number: retry + 1, status, startTime, ms: 10, step: '', error: '', artifacts: [], cleanupErrors: [],
    phase, workerIndex: retry, retry, testId,
    evidence: { key: { operationId: nextOperation, phase, project, testId, workerIndex: retry, retry },
      caseId: id, file, requestedBrowser: project, observedAt: startTime, runtime,
      processes: [{ status: 'verified', ordinal: 1, role: 'worker', actualBrowser: project, browserVersion: '124.0',
        engineVersion: '124.0', engine: 'chromium', channel: 'chrome', product: 'Google Chrome', image: 'chrome',
        versionSource: 'package', browserPid: 20 + retry, launchPid: 20 + retry }],
      source: { status: 'verified', expectedSha256: sourceSha, observedSha256: sourceSha },
      revision: { candidate: revision, confirmed: revision } },
  };
}

function savedRetryHistory(attempts: AttemptV2[]): RunResultV2 {
  const { id, file, project } = smokeChrome;
  const setupPair = { id: setup.id, file: setup.file, project: 'setup-chrome' };
  const detail = { requestedBrowser: project, step: '', error: '', shots: [] };
  const setupResult: BrowserResultV2 = { ...detail, role: 'setup', file: setup.file, title: setup.id,
    status: 'missing', passed: false, flaky: false, retryCount: 0, ms: 0, attempts: [],
    classification: classifyPair({ status: 'missing', attempts: [] }) };
  const pair = { ...detail, role: 'product' as const, file, title: id, status: 'passed' as const, passed: true,
    retryCount: 1, ms: attempts.length * 10, attempts };
  const classification = classifyPair(pair);
  return { schemaVersion: 2, operationId: nextOperation, codeRevision: revision, environment: runtime,
    publicationState: 'local', finished: true, docId: 0, journal: '', published: false,
    startedAt: '2026-11-30T08:00:00.000Z', finishedAt: '2026-11-30T09:30:00.000Z', stand: null,
    setupId: setup.id, browsers: [project], expected: [smokeChrome], expectedSetup: [setupPair],
    expectedProductIds: [id], executedProductIds: [id], exitCode: 0, playwrightExitCode: 0, signal: null, outcome: 'passed',
    diagnostics: [], registry: { uncheckedIds: [] }, unmatchedTests: [],
    tests: { [setup.id]: { [setupPair.project]: setupResult }, [id]: { [project]: {
      ...pair, flaky: classification.outcome === 'flaky', classification,
    } } },
  };
}

test.each([
  [true, 'flaky', true], [false, 'not-run', false],
] as const)('a saved retry history with first attempt=%s leaves latest outcome %s unresolved', (hasFirst, outcome, applicable) => {
  const retry = savedAttempt('passed', 1);
  const attempts = hasFirst ? [savedAttempt('failed', 0), retry] : [retry];
  const saved = readSavedResult(Buffer.from(JSON.stringify(savedRetryHistory(attempts))));
  if (saved.kind !== 'v2') throw Error('Expected a v2 saved result.');
  const pair = saved.result.tests[smokeChrome.id][smokeChrome.project];
  expect(pair.passed).toBe(true);
  expect(pair.attempts.map(({ evidence }) => verifiedSourceSha256(evidence?.source))).toEqual(attempts.map(() => sourceSha));
  const classification = classifyPair(pair);
  expect(classification).toMatchObject({ outcome, evidenceApplicable: applicable });
  const normalized = nextObservation({ outcome: classification.outcome, applicable: classification.evidenceApplicable });
  expect(summarizeCoverage(expected, [...fourPasses, normalized])).toEqual(firstUnresolved);
});
