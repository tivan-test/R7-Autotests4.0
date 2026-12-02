import { isDeepStrictEqual } from 'node:util';
import { verifiedSourceSha256, type StoredSourceFact } from './attempt-source-evidence';
import type { NativeExecution } from './native-execution';
import { sameYandexTuple, type YandexCompatibilityTuple } from './browser-environment';
import { isAttemptBrowserVersion, matchesAttemptBrowserIdentity, type BrowserRuntime, type VerifiedAttemptProcess } from './browser-evidence';
import { rosettaImageLabel } from './browser-process-image';
import type { BrowserId } from './browsers';
import { isEngineTargets, type EngineTargets } from './engine-targets';
import { isRowId } from './juxt';
import { attemptPlaywrightVersion, isAttemptTestId, maxAttemptProcesses, type PhaseAttemptFact } from './phase-attempt-evidence';
import type { Attempt, BrowserResult, RunResult, TestPair } from './run-result';
import { browserProjectIds, isKnownProjectName, isSetupProjectName, setupProjectName } from './selection';

export type StoredAttemptFact = Omit<PhaseAttemptFact, 'source'> & { source: StoredSourceFact };
export type AttemptRuntime = Omit<BrowserRuntime, 'codeRevision'>;
export type Preflight = { id: BrowserId } & (
  { status: 'blocked'; reason: string } |
  { status: 'available'; product: string; engine: string; engineVersion: string; browserVersion: string; channel?: string; build?: string }
);

export type AttemptV2 = Attempt & {
  phase: string | null;
  testId: string | null;
  workerIndex: number;
  retry: number;
  evidence: StoredAttemptFact | null;
  evidenceMissing?: 'phase-unavailable' | 'test-id-unavailable' | 'phase-correlation-unavailable' |
    'phase-pair-unselected' | 'duplicate-attempt-key';
  yandexCompatibility?: YandexCompatibilityTuple[];
};
export type PairOutcome = 'passed' | 'flaky' | 'failed' | 'blocked' | 'skipped' | 'interrupted' | 'not-run';
export type PairClassification = { outcome: PairOutcome; evidenceApplicable: boolean; endedAt?: string; reason?: string };
type ClassifierInput = Pick<BrowserResult, 'status' | 'outsidePlan' | 'reason'> & { attempts: readonly AttemptV2[] };
export type BrowserResultV2 = Omit<BrowserResult, 'attempts'> & {
  requestedBrowser: BrowserId | null;
  attempts: AttemptV2[];
  classification: PairClassification;
};
export type RunResultV2 = Omit<RunResult, 'tests' | 'unmatchedTests'> & {
  schemaVersion: 2;
  expectedSetup: TestPair[];
  engineTargets?: EngineTargets;
  enginePlanSha256?: string;
  environment: AttemptRuntime | null;
  preflight?: Preflight[];
  nativeExecution?: NativeExecution;
  publicationState: 'local' | 'deferred';
  tests: Record<string, Record<string, BrowserResultV2>>;
  unmatchedTests: { id: string | null; project: string; test: BrowserResultV2 }[];
};
type LegacyRunResult = RunResult & { schemaVersion?: 1 };
type SavedRunResult =
  | { kind: 'legacy'; result: LegacyRunResult; rawBytes: Uint8Array }
  | { kind: 'v2'; result: RunResultV2; rawBytes: Uint8Array };

export function isVersion2(result: RunResult | RunResultV2): result is RunResultV2 {
  return 'schemaVersion' in result && result.schemaVersion === 2;
}

export function isVersion2Pair(pair: BrowserResult): pair is BrowserResultV2 {
  return 'classification' in pair;
}

export function isVersion2Attempt(attempt: Attempt): attempt is AttemptV2 {
  return 'phase' in attempt;
}

export function observedAttemptKey(operationId: string, project: string,
  { phase, testId, workerIndex, retry }: Pick<AttemptV2, 'phase' | 'testId' | 'workerIndex' | 'retry'>) {
  if (!phase || !isAttemptTestId(testId) || workerIndex < 0) return;
  return JSON.stringify([operationId, phase, project, testId, workerIndex, retry]);
}

const failed = (attempt: Attempt) => attempt.status === 'failed' || attempt.status === 'timedOut';
const completed = (attempt: Attempt) => attempt.status === 'passed' || failed(attempt);

function attemptProblems(attempt: AttemptV2): string[] {
  const fact = attempt.evidence;
  if (!fact) return [attempt.evidenceMissing ?? 'phase-correlation-unavailable'];
  const problems: string[] = [];
  const processesConfirmed = !fact.processReason && canonicalUtc(fact.observedAt) &&
    fact.runtime.playwrightVersion === attemptPlaywrightVersion && fact.processes.length <= maxAttemptProcesses &&
    fact.processes.filter(process => process.role === 'worker').length === 1 &&
    fact.processes.every((process, index) => process.status === 'verified' &&
      validProcess(process, index, fact.requestedBrowser, fact.runtime)) &&
    unique(fact.processes.flatMap(process => process.status === 'verified' ? [process.browserPid] : []));
  if (!processesConfirmed) {
    const reasons = fact.processes.flatMap(process => process.status === 'unknown' ? [process.reason] : []);
    problems.push(fact.processReason ?? (reasons.join(', ') || 'observation-missing'));
  }
  if (fact.source.status === 'unknown') problems.push(fact.source.reason);
  else if (!validSource(fact.source)) problems.push('source-drift');
  // The reader validates native headers separately. An unknown source by itself
  // leaves the historical 40-hex revision format in place.
  const native = fact.source.status === 'verified' ? 'basis' in fact.source :
    fact.revision.confirmed?.length === 64 && fact.runtime.runtime === 'native' &&
    fact.runtime.os === 'darwin' && fact.runtime.arch === 'arm64';
  if (!fact.revision.confirmed || !validRevision(fact.revision, native)) {
    problems.push(fact.revision.reason ?? 'revision-unconfirmed');
  }
  if (fact.requestedBrowser === 'yandex' && fact.processes.some(process => process.status === 'verified' &&
      !attempt.yandexCompatibility?.some(record => sameYandexTuple({ ...fact.runtime, browserVersion: process.browserVersion }, record)))) {
    problems.push('yandex-compatibility-unconfirmed');
  }
  return problems;
}

export function classifyPair(pair: ClassifierInput): PairClassification {
  const { attempts, status } = pair;
  const last = attempts.at(-1);
  const completedAt = last && completed(last) ? Date.parse(last.startTime) + last.ms : NaN;
  const endedAt = Number.isFinite(completedAt) && Math.abs(completedAt) <= 8.64e15
    ? new Date(completedAt).toISOString() : undefined;
  const observedTime = endedAt ? { endedAt } : {};
  if (status === 'blocked' || status === 'skipped' || status === 'interrupted' || status === 'missing') {
    return { outcome: status === 'missing' ? 'not-run' : status, evidenceApplicable: false, ...observedTime,
      ...(pair.reason && { reason: pair.reason }) };
  }
  if (!last || !endedAt || last.status !== status ||
      attempts.some((attempt, index) => attempt.retry !== index || attempt.number !== index + 1 ||
        attempt.phase !== last.phase || attempt.testId !== last.testId ||
        (index < attempts.length - 1 && !failed(attempt)))) {
    return { outcome: 'not-run', evidenceApplicable: false, ...observedTime, reason: 'История попыток неполная или неоднозначная.' };
  }
  const outcome = failed(last) ? 'failed' : attempts.length === 1 ? 'passed' : 'flaky';
  const problems = pair.outsidePlan ? ['Фактическая запись вне плана.'] : [...new Set(attempts.flatMap(attemptProblems))];
  if (!problems.length && new Set(attempts.map(attempt => attempt.evidence?.revision.confirmed)).size > 1)
    problems.push('revision-changed-between-attempts');
  if (!problems.length && new Set(attempts.map(attempt => verifiedSourceSha256(attempt.evidence?.source))).size > 1)
    problems.push('source-changed-between-attempts');
  return { outcome, evidenceApplicable: problems.length === 0, ...observedTime,
    ...(problems.length && { reason: problems.join(' · ') }) };
}

export function browserCheckbox(outcome: PairOutcome, applicable: boolean): boolean | undefined {
  if (!applicable) return;
  if (outcome === 'passed') return true;
  if (outcome === 'failed' || outcome === 'flaky') return false;
}

export function pairSummary(result: RunResultV2): string[] {
  const summary = (label: string, pairs: readonly TestPair[]) => {
    const outcomes = pairs.map(({ id, project }) => classifyPair(result.tests[id][project]));
    const count = (outcome: PairOutcome) => outcomes.filter(pair => pair.outcome === outcome).length;
    const strict = outcomes.filter(pair => browserCheckbox(pair.outcome, pair.evidenceApplicable) === true).length;
    return `${label} — ${pairs.length}. Строгих проходов — ${strict}. Прошли по Playwright с первой попытки — ${count('passed')}. Нестабильных — ${count('flaky')}. Упало — ${count('failed')}. Заблокировано — ${count('blocked')}. Пропущено — ${count('skipped')}. Прервано — ${count('interrupted')}. Без полного результата — ${count('not-run')}.`;
  };
  return [summary('Продуктовые пары', result.expected), summary('Подготовка', result.expectedSetup)];
}

export function pairFactLabel(pair: BrowserResultV2): string {
  const { outcome, reason, endedAt, evidenceApplicable } = classifyPair(pair);
  return [`Запрошен — ${pair.requestedBrowser ?? 'не определён'}. Исход пары — ${outcome}.`,
    evidenceApplicable ? 'Доказательство применимо.' : 'Доказательство неприменимо.',
    reason, endedAt && `Время факта — ${endedAt}.`].filter(Boolean).join(' ');
}

function engineProcessLabel(process: VerifiedAttemptProcess): string {
  return `${process.engine} ${process.engineVersion} · ${process.product}${process.build ? ' · ' + process.build : ''}`;
}

export function observedEngineLabel(result: RunResultV2): string {
  const observed = new Set<string>();
  for (const { id, project } of [...result.expectedSetup, ...result.expected]) {
    for (const attempt of result.tests[id][project].attempts) {
      for (const process of attempt.evidence?.processes ?? []) {
        if (process.status === 'verified') observed.add(engineProcessLabel(process));
      }
    }
  }
  return `Фактические движки — ${[...observed].join(', ') || 'не подтверждены'}.`;
}

export function attemptFactLabel(attempt: AttemptV2, engineMode = false): string {
  const fact = attempt.evidence;
  const scope = attempt.phase ? `Фаза — ${attempt.phase}.` : '';
  if (!fact) return [scope, 'Фактический профиль неизвестен.', attempt.evidenceMissing].filter(Boolean).join(' ');
  const actual = fact.processes.flatMap(process => process.status === 'verified'
    ? [`${engineMode ? engineProcessLabel(process) : `${process.actualBrowser} ${process.browserVersion}`} (${process.role})`] : []);
  const profiles = engineMode ? 'Фактические движки' : 'Фактические профили';
  const provenance = engineMode ? [
    `SHA-256 сценария — ${verifiedSourceSha256(fact.source) ?? 'не подтверждён'}. Редакция — ${fact.revision.confirmed ?? 'не подтверждена'}.`,
    fact.source.status === 'verified' && 'basis' in fact.source && fact.source.basis === 'immutable-docker-image'
      ? `Манифест образа Docker SHA-256 — ${fact.source.manifestSha256}.` : '',
  ] : [];
  return [scope, actual.length ? `${profiles} — ${actual.join(', ')}.` : 'Фактический профиль неизвестен.',
    `Среда — ${fact.runtime.os} ${fact.runtime.osVersion}, ${fact.runtime.arch}, Playwright ${fact.runtime.playwrightVersion}.`,
    ...provenance, ...attemptProblems(attempt)].filter(Boolean).join(' ');
}

type Dict = Record<string, unknown>;
const record = (value: unknown): value is Dict => !!value && typeof value === 'object' && !Array.isArray(value);
const string = (value: unknown): value is string => typeof value === 'string';
const int = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const duration = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const bool = (value: unknown): value is boolean => typeof value === 'boolean';
const isId = (value: unknown): value is string => string(value) && /^(SM|RG)-\d{4}$/.test(value);
const sha = (value: unknown): value is string => string(value) && /^[a-f0-9]{40}$/i.test(value);
const nativeGitId = (value: unknown): value is string => string(value) && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
const launchId = (value: unknown): value is string => string(value) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const sha256 = (value: unknown): value is string => string(value) && /^[a-f0-9]{64}$/.test(value);
const pid = (value: unknown): value is number => int(value) && value > 0;
const by = <T>(predicate: (value: unknown) => value is T) => (value: unknown): value is T[] =>
  Array.isArray(value) && value.every(predicate);
const optional = (value: unknown, predicate: (value: unknown) => boolean) => value === undefined || predicate(value);
const nullable = (value: unknown, predicate: (value: unknown) => boolean) => value === null || predicate(value);
const oneOf = (value: unknown, choices: readonly string[]): value is string => string(value) && choices.includes(value);
const unique = (values: readonly unknown[]) => new Set(values).size === values.length;
const canonicalUtc = (value: unknown): value is string => string(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const safeToken = (value: unknown): value is string => string(value) && /^[A-Za-z0-9][A-Za-z0-9 +._-]{0,127}$/.test(value);
const relativePath = (value: unknown): value is string => string(value) &&
  /^(?:[\w.-]+\/)*[\w.-]+$/.test(value) && value.split('/').every(part => part !== '.' && part !== '..');
const artifact = (value: unknown): value is string => relativePath(value) && value.includes('/');
const processReasons = ['observation-incomplete', 'process-unconfirmed', 'browser-engine-mismatch'] as const;
const attemptStatuses = ['passed', 'failed', 'timedOut', 'skipped', 'interrupted'] as const;
const pairStatuses = [...attemptStatuses, 'blocked', 'missing'];
const browserId = (value: unknown): value is BrowserId => oneOf(value, browserProjectIds);
const phaseName = (value: unknown) => string(value) &&
  (/^products-\d{4,}$/.test(value) || browserProjectIds.some(id => value === setupProjectName(id)));
const sameAttempt = (first: Dict, second: Dict) => first.phase === second.phase && first.testId === second.testId &&
  first.workerIndex === second.workerIndex && first.retry === second.retry;

function noPrototypeKeys(value: unknown): boolean {
  if (Array.isArray(value)) return value.every(noPrototypeKeys);
  return !record(value) || Object.entries(value).every(([key, child]) =>
    key !== '__proto__' && key !== 'constructor' && key !== 'prototype' && noPrototypeKeys(child));
}

function check(condition: unknown): asserts condition {
  if (!condition) throw Error('Повреждённый сохранённый результат Runner.');
}

function only(value: Dict, keys: readonly string[]) {
  return Object.keys(value).every(key => keys.includes(key));
}

function validAttempt(value: unknown, v2: boolean): value is Dict {
  if (!record(value) || !pid(value.number) || !oneOf(value.status, attemptStatuses) ||
      !canonicalUtc(value.startTime) || !duration(value.ms) || Math.abs(Date.parse(value.startTime) + value.ms) > 8.64e15 ||
      !string(value.step) || !string(value.error) || !by(artifact)(value.artifacts) ||
      !optional(value.cleanupErrors, by(string)) || !optional(value.expectation, string) || !optional(value.reason, string)) return false;
  if (!v2) return !['phase', 'testId', 'workerIndex', 'retry', 'evidence', 'evidenceMissing', 'yandexCompatibility']
    .some(field => Object.hasOwn(value, field));
  return by(string)(value.cleanupErrors) && int(value.retry) && value.number === value.retry + 1 &&
    int(value.workerIndex) && nullable(value.phase, phaseName) && nullable(value.testId, isAttemptTestId) &&
    (value.evidence === null ? oneOf(value.evidenceMissing, ['phase-unavailable', 'test-id-unavailable', 'phase-correlation-unavailable',
      'phase-pair-unselected', 'duplicate-attempt-key']) &&
      value.yandexCompatibility === undefined :
      value.evidenceMissing === undefined && record(value.evidence) && value.phase !== null && value.testId !== null);
}

function validPair(value: unknown, v2: boolean): value is Dict {
  return record(value) && oneOf(value.role, ['setup', 'product']) &&
    (v2 || (!Object.hasOwn(value, 'classification') && !Object.hasOwn(value, 'requestedBrowser'))) &&
    (relativePath(value.file) || (value.outsidePlan === true && value.file === '')) &&
    string(value.title) && oneOf(value.status, pairStatuses) && bool(value.passed) && bool(value.flaky) &&
    int(value.retryCount) && duration(value.ms) && string(value.step) && string(value.error) && by(artifact)(value.shots) &&
    optional(value.registryRowId, isRowId) && optional(value.reason, string) && optional(value.expectation, string) &&
    optional(value.outsidePlan, marker => marker === true) && Array.isArray(value.attempts) &&
    value.attempts.every(attempt => validAttempt(attempt, v2));
}

const testPair = (value: unknown): value is TestPair => record(value) && isId(value.id) &&
  string(value.project) && isKnownProjectName(value.project) && relativePath(value.file);

function commonResult(value: Dict, v2: boolean, native: boolean) {
  check(bool(value.finished) && int(value.docId) && string(value.journal) && bool(value.published) &&
    nullable(value.codeRevision, native ? nativeGitId : sha) && canonicalUtc(value.startedAt) && canonicalUtc(value.finishedAt) &&
    Date.parse(value.finishedAt) >= Date.parse(value.startedAt) && nullable(value.stand, string) &&
    value.setupId === 'SM-0000' && by(string)(value.browsers) &&
    value.browsers.every(id => isKnownProjectName(id) && !isSetupProjectName(id)) && unique(value.browsers) &&
    by(isId)(value.expectedProductIds) && unique(value.expectedProductIds) &&
    by(isId)(value.executedProductIds) && unique(value.executedProductIds) &&
    by(testPair)(value.expected) && int(value.exitCode) && nullable(value.playwrightExitCode, int) &&
    nullable(value.signal, signal => string(signal) && /^SIG[A-Z0-9]{2,20}$/.test(signal)) &&
    oneOf(value.outcome, ['passed', 'failed', 'incomplete']) && by(string)(value.diagnostics) &&
    record(value.registry) && by(isId)(value.registry.uncheckedIds) && optional(value.registry.snapshot, string) &&
    optional(value.registry.exportedAt, canonicalUtc) && optional(value.registry.reason, string) &&
    optional(value.preparation, preparation => Array.isArray(preparation) && preparation.every(fact =>
      record(fact) && oneOf(fact.role, ['П1', 'П2', 'П3', 'RG-0179']) && optional(fact.browserId, browserId) &&
      string(fact.step) && string(fact.message) && optional(fact.screenshot, artifact) && optional(fact.readyAfter, canonicalUtc))) &&
    record(value.tests) && Array.isArray(value.unmatchedTests));
  for (const [id, projects] of Object.entries(value.tests)) {
    check(isId(id) && record(projects));
    for (const [project, pair] of Object.entries(projects)) {
      check(validPair(pair, v2) && (isKnownProjectName(project) || pair.outsidePlan === true));
    }
  }
  for (const entry of value.unmatchedTests) {
    check(record(entry) && nullable(entry.id, isId) && string(entry.project) &&
      validPair(entry.test, v2) && entry.test.outsidePlan === true);
  }
  check(unique(value.expected.map(pair => `${pair.id}:${pair.project}`)));
}

function validRuntime(value: unknown): value is Dict {
  return record(value) && only(value, ['runtime', 'os', 'osVersion', 'arch', 'daemonArch', 'emulation', 'playwrightVersion']) &&
    oneOf(value.runtime, ['native', 'docker']) && safeToken(value.os) && safeToken(value.osVersion) && safeToken(value.arch) &&
    nullable(value.daemonArch, safeToken) && nullable(value.emulation, bool) && safeToken(value.playwrightVersion);
}

function validPreflight(value: unknown): value is Dict {
  if (!record(value) || !browserId(value.id)) return false;
  if (value.status === 'blocked') return only(value, ['id', 'status', 'reason']) && string(value.reason);
  return value.status === 'available' && only(value, ['id', 'status', 'product', 'engine', 'browserVersion', 'engineVersion', 'channel', 'build']) &&
    safeToken(value.product) && oneOf(value.engine, ['chromium', 'firefox', 'webkit']) &&
    isAttemptBrowserVersion(value.browserVersion) && isAttemptBrowserVersion(value.engineVersion) &&
    optional(value.channel, safeToken) && optional(value.build, safeToken);
}

function validSource(value: unknown) {
  if (!record(value)) return false;
  if (value.status === 'verified') {
    if (value.basis === 'immutable-native-image') return only(value,
      ['status', 'basis', 'expectedSha256', 'imageSourceSha256', 'launchRef']) && launchId(value.launchRef) &&
      sha256(value.expectedSha256) && value.imageSourceSha256 === value.expectedSha256;
    if (value.basis === 'immutable-docker-image') return only(value,
      ['status', 'basis', 'expectedSha256', 'imageSourceSha256', 'manifestSha256']) && sha256(value.manifestSha256) &&
      sha256(value.expectedSha256) && value.imageSourceSha256 === value.expectedSha256;
    return only(value, ['status', 'expectedSha256', 'observedSha256']) &&
      sha256(value.expectedSha256) && value.observedSha256 === value.expectedSha256;
  }
  return only(value, ['status', 'expectedSha256', 'reason']) && value.status === 'unknown' &&
    oneOf(value.reason, ['source-unobserved', 'source-drift', 'source-loader-unavailable']) &&
    (value.reason === 'source-unobserved' ? optional(value.expectedSha256, sha256) : sha256(value.expectedSha256));
}

function validRevision(value: unknown, native = false) {
  const validCommit = native ? nativeGitId : sha;
  if (!record(value) || !only(value, ['candidate', 'confirmed', 'reason']) || !nullable(value.candidate, validCommit)) return false;
  if (value.confirmed === null) return oneOf(value.reason, ['revision-unconfirmed', 'revision-drift',
    'revision-dependencies-unverified', 'revision-build-unverified']);
  return validCommit(value.confirmed) && value.candidate === value.confirmed && value.reason === undefined;
}

function validProcess(value: unknown, index: number, requested: BrowserId, runtime: Dict) {
  if (!record(value) || value.ordinal !== index + 1 || !oneOf(value.role, ['worker', 'native-picker'])) return false;
  if (value.status === 'unknown') {
    return value.reason === 'guest-main-unverified'
      ? only(value, ['ordinal', 'role', 'status', 'reason', 'osImage', 'launchPid', 'engineVersion']) &&
        runtime.os === 'linux' && value.osImage === rosettaImageLabel && pid(value.launchPid) && isAttemptBrowserVersion(value.engineVersion)
      : only(value, ['ordinal', 'role', 'status', 'reason']) && oneOf(value.reason, processReasons);
  }
  return value.status === 'verified' && only(value, ['ordinal', 'role', 'status', 'actualBrowser', 'engine', 'channel',
    'product', 'image', 'build', 'versionSource', 'browserVersion', 'engineVersion', 'browserPid', 'launchPid']) &&
    pid(value.browserPid) && pid(value.launchPid) && (value.role === 'worker' || value.role === 'native-picker') &&
    matchesAttemptBrowserIdentity(value as VerifiedAttemptProcess, requested, value.role, String(runtime.os), String(runtime.arch));
}

function validEvidence(attempt: Dict, pair: Dict, operationId: string, id: string | null, project: string, native: boolean) {
  const { evidence, yandexCompatibility } = attempt;
  if (evidence === null) return;
  check(record(evidence) && record(evidence.key) && browserId(pair.requestedBrowser) &&
    only(evidence, ['key', 'caseId', 'file', 'requestedBrowser', 'observedAt', 'processes', 'processReason', 'runtime', 'source', 'revision']) &&
    only(evidence.key, ['operationId', 'phase', 'project', 'testId', 'workerIndex', 'retry']) &&
    evidence.key.operationId === operationId && evidence.key.project === project && sameAttempt(evidence.key, attempt) &&
    evidence.caseId === id && evidence.file === pair.file && evidence.requestedBrowser === pair.requestedBrowser &&
    validRuntime(evidence.runtime) && validSource(evidence.source) && validRevision(evidence.revision, native) && Array.isArray(evidence.processes));
  if (!evidence.processes.length) {
    check(evidence.observedAt === null && oneOf(evidence.processReason, ['annotation-invalid', 'observation-missing', 'duplicate-attempt']));
  } else {
    const { runtime, processes, requestedBrowser } = evidence;
    check(browserId(requestedBrowser) && runtime.playwrightVersion === attemptPlaywrightVersion && canonicalUtc(evidence.observedAt) &&
      evidence.processReason === undefined && processes.length <= maxAttemptProcesses &&
      processes.every((value, index) => validProcess(value, index, requestedBrowser, runtime)) &&
      processes.filter(value => value.role === 'worker').length === 1 &&
      unique(processes.filter(value => value.status === 'verified').map(value => value.browserPid)));
  }
  if (yandexCompatibility !== undefined) {
    check(evidence.requestedBrowser === 'yandex' && Array.isArray(yandexCompatibility) &&
      unique(yandexCompatibility.map(tuple => record(tuple) ? tuple.browserVersion : null)));
    const runtime = evidence.runtime;
    check(yandexCompatibility.every(tuple => record(tuple) &&
      only(tuple, ['os', 'osVersion', 'arch', 'browserVersion', 'playwrightVersion']) && isAttemptBrowserVersion(tuple.browserVersion) &&
      evidence.processes instanceof Array && evidence.processes.some(process => process.status === 'verified' &&
        sameYandexTuple({ os: String(runtime.os), osVersion: String(runtime.osVersion), arch: String(runtime.arch),
          playwrightVersion: String(runtime.playwrightVersion), browserVersion: process.browserVersion }, tuple as YandexCompatibilityTuple))));
  }
}

function validPlanPair(pair: TestPair, requested: readonly BrowserId[], setup: boolean) {
  const label = setup ? requested.some(id => pair.project === setupProjectName(id)) : requested.some(id => pair.project === id);
  const file = setup ? /^setup\/SM-0000-[\w-]+\.setup\.ts$/ : /^(smoke|regress)\/(SM|RG)-\d{4}-[\w-]+\.spec\.ts$/;
  return label && file.test(pair.file) && pair.file.split('/')[1].startsWith(pair.id + '-') &&
    (setup ? pair.id === 'SM-0000' : pair.id !== 'SM-0000' && pair.file.startsWith(pair.id.startsWith('SM-') ? 'smoke/' : 'regress/'));
}

function nativeInputs(result: RunResultV2, planned: ReadonlyMap<string, string>) {
  const header: unknown = result.nativeExecution;
  const inputs = new Map<string, string>();
  if (header === undefined) return inputs;
  check(record(header) && only(header, ['version', 'sealed', 'operationId', 'launchRef', 'platform', 'arch', 'bunVersion',
    'playwrightVersion', 'commit', 'tree', 'imageSha256', 'projectManifestSha256', 'depsManifestSha256', 'bunSha256',
    'lockSha256', 'inputs']) && header.version === 1 && bool(header.sealed) && header.operationId === result.operationId &&
    launchId(header.operationId) && launchId(header.launchRef) && header.platform === 'darwin' && header.arch === 'arm64' &&
    header.bunVersion === '1.4.4' && header.playwrightVersion === attemptPlaywrightVersion &&
    nativeGitId(header.commit) && nativeGitId(header.tree) && header.commit.length === header.tree.length &&
    header.commit === result.codeRevision && [header.imageSha256, header.projectManifestSha256, header.depsManifestSha256,
      header.bunSha256, header.lockSha256].every(sha256) && Array.isArray(header.inputs) && header.inputs.length === planned.size);
  const runtime = result.environment;
  check(runtime?.runtime === 'native' && runtime.os === header.platform && runtime.arch === header.arch &&
    runtime.daemonArch === null && runtime.emulation === null && runtime.playwrightVersion === header.playwrightVersion);
  const byId = new Map<string, string>();
  for (const entry of header.inputs) {
    check(record(entry) && only(entry, ['id', 'project', 'file', 'sourceSha256']));
    const { sourceSha256 } = entry;
    check(testPair(entry) && sha256(sourceSha256));
    const key = `${entry.id}:${entry.project}`;
    check(!inputs.has(key) && planned.has(key) && 'tests/web-pc/' + planned.get(key) === entry.file &&
      (!byId.has(entry.id) || byId.get(entry.id) === sourceSha256));
    inputs.set(key, sourceSha256);
    byId.set(entry.id, sourceSha256);
  }
  return inputs;
}

function validateV2(result: RunResultV2) {
  check(by(browserId)(result.browsers) && result.browsers.length > 0 && by(testPair)(result.expectedSetup) &&
    (result.publicationState === 'local' || result.publicationState === 'deferred') &&
    !result.published && result.docId === 0 && result.journal === '' && nullable(result.environment, validRuntime) &&
    optional(result.preflight, entries => Array.isArray(entries) && entries.every(validPreflight) &&
      entries.every(entry => browserId(entry.id) && result.browsers.includes(entry.id)) && unique(entries.map(entry => entry.id))));
  const projects = result.browsers;
  if (Object.hasOwn(result, 'engineTargets')) {
    check(!result.experimental && sha256(result.enginePlanSha256) && isEngineTargets(result.engineTargets, projects) &&
      !result.preflight?.some(entry => entry.status === 'available' && (entry.engine !== entry.id || entry.channel !== undefined)));
  } else check(!Object.hasOwn(result, 'enginePlanSha256'));
  check(result.expectedSetup.length === projects.length && unique(result.expectedSetup.map(pair => pair.project)) &&
    new Set(result.expectedSetup.map(pair => pair.file)).size === 1 &&
    result.expectedSetup.every(pair => validPlanPair(pair, projects, true)) &&
    result.expected.every(pair => validPlanPair(pair, projects, false)));
  const planned = new Map([...result.expected, ...result.expectedSetup].map(pair => [`${pair.id}:${pair.project}`, pair.file]));
  check(result.expected.length === result.expectedProductIds.length * projects.length &&
    result.expected.every(pair => result.expectedProductIds.includes(pair.id)) &&
    result.expectedProductIds.every(id => new Set(result.expected.filter(pair => pair.id === id).map(pair => pair.file)).size === 1) &&
    planned.size === result.expected.length + result.expectedSetup.length);
  const { nativeExecution } = result;
  const dockerEngineMode = !!result.engineTargets && result.environment?.runtime === 'docker';
  let dockerManifestSha256: string | undefined;
  const inputDigests = nativeInputs(result, planned);
  const phases = new Map<string, string>();
  const observedKeys = new Map<string, { count: number; claimsUniqueBinding: boolean }>();
  const phasePairCounts = new Map<string, number>();
  const confirmedPhasePairs = new Set<string>();
  const executed = new Set<string>();
  function visit(id: string | null, project: string, pair: BrowserResultV2) {
    const phasePairs = new Set<string>();
    const requested = browserProjectIds.find(browser => project === browser || project === setupProjectName(browser)) ?? null;
    check(pair.requestedBrowser === requested && pair.role === (id === result.setupId && isSetupProjectName(project) ? 'setup' : 'product'));
    for (const attempt of pair.attempts) {
      let immutableBinding = false;
      const phasePair = (nativeExecution || dockerEngineMode) && attempt.phase && JSON.stringify([attempt.phase, id, pair.file, project]);
      if (phasePair) phasePairs.add(phasePair);
      if (attempt.phase && !pair.outsidePlan) {
        check((pair.role === 'setup' && attempt.phase === project) ||
          (pair.role === 'product' && attempt.phase.startsWith('products-')));
        const scope = JSON.stringify([id, project, pair.file]);
        check(!phases.has(attempt.phase) || phases.get(attempt.phase) === scope);
        phases.set(attempt.phase, scope);
      }
      validEvidence(attempt as unknown as Dict, pair as unknown as Dict, result.operationId, id, project, !!nativeExecution);
      if (attempt.evidence) {
        check(isDeepStrictEqual(attempt.evidence.runtime, result.environment) &&
          attempt.evidence.revision.candidate === result.codeRevision);
        const { source, revision } = attempt.evidence;
        const basis = source.status === 'verified' && 'basis' in source ? source.basis : undefined;
        if (source.status === 'verified' && 'basis' in source) {
          if (source.basis === 'immutable-native-image') {
            check(nativeExecution?.sealed && source.launchRef === nativeExecution.launchRef &&
              source.imageSourceSha256 === inputDigests.get(`${id}:${project}`) && revision.confirmed === nativeExecution.commit);
          } else {
            check(dockerEngineMode && result.environment?.os === 'linux' && phasePair && !pair.outsidePlan &&
              revision.confirmed && attempt.evidence.processReason !== 'duplicate-attempt' &&
              (dockerManifestSha256 === undefined || dockerManifestSha256 === source.manifestSha256));
            dockerManifestSha256 = source.manifestSha256;
            confirmedPhasePairs.add(phasePair);
            immutableBinding = true;
          }
        }
        if (dockerEngineMode && (source.status === 'verified' || revision.confirmed)) check(basis === 'immutable-docker-image');
        if (nativeExecution && revision.confirmed) {
          check(nativeExecution.sealed && phasePair && !pair.outsidePlan && inputDigests.has(`${id}:${project}`) &&
            revision.confirmed === nativeExecution.commit && attempt.evidence.processReason !== 'duplicate-attempt');
          confirmedPhasePairs.add(phasePair);
          immutableBinding = true;
        }
        if (nativeExecution && source.status === 'verified') check('basis' in source);
      }
      const key = observedAttemptKey(result.operationId, project, attempt);
      if (key) {
        const observed = observedKeys.get(key) ?? { count: 0, claimsUniqueBinding: false };
        observed.count++;
        if (immutableBinding || attempt.evidence && attempt.evidence.processReason !== 'duplicate-attempt') observed.claimsUniqueBinding = true;
        observedKeys.set(key, observed);
      }
    }
    // Retries in one test record belong to the same phase/pair membership.
    for (const phasePair of phasePairs) phasePairCounts.set(phasePair, (phasePairCounts.get(phasePair) ?? 0) + 1);
    const classification = classifyPair(pair);
    const final = pair.attempts.at(-1);
    if (pair.status === 'missing' || pair.status === 'blocked') check(!final);
    else if (pair.status === 'interrupted') check(final && ['interrupted', 'failed', 'timedOut'].includes(final.status));
    else if (pair.status === 'skipped') check(!final || final.status === 'skipped');
    else check(final && final.status === pair.status);
    check(isDeepStrictEqual(pair.classification, classification) && pair.passed === (pair.status === 'passed') &&
      pair.flaky === (classification.outcome === 'flaky') &&
      pair.retryCount === Math.max(0, ...pair.attempts.map(attempt => attempt.retry)) &&
      pair.ms === pair.attempts.reduce((sum, attempt) => sum + attempt.ms, 0) &&
      isDeepStrictEqual(pair.shots, pair.attempts.flatMap(attempt => attempt.artifacts.filter(path => path.endsWith('.png')))));
    if (id && id !== result.setupId && pair.attempts.some(attempt => attempt.status !== 'skipped')) executed.add(id);
  }
  for (const [id, projects] of Object.entries(result.tests)) for (const [project, pair] of Object.entries(projects)) {
    if (!pair.outsidePlan) {
      check(planned.get(`${id}:${project}`) === pair.file);
      planned.delete(`${id}:${project}`);
    }
    visit(id, project, pair);
  }
  for (const { id, project, test } of result.unmatchedTests) visit(id, project, test);
  check([...observedKeys.values()].every(({ count, claimsUniqueBinding }) => count === 1 || !claimsUniqueBinding));
  check([...confirmedPhasePairs].every(phasePair => phasePairCounts.get(phasePair) === 1));
  check(planned.size === 0 && result.executedProductIds.length === executed.size &&
    result.executedProductIds.every(id => executed.has(id)));
}

export function readSavedResult(rawBytes: Uint8Array, mode?: 'publication'): SavedRunResult {
  let payload: unknown;
  try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBytes)); }
  catch { throw Error('Повреждённый JSON сохранённого результата Runner.'); }
  check(record(payload) && noPrototypeKeys(payload) && isRowId(payload.operationId) &&
    optional(payload.experimental, marker => marker === true));
  if (mode === 'publication' && payload.experimental === true)
    throw Error('Экспериментальный прогон Яндекс Браузера нельзя опубликовать в Juxt.');
  const version = Object.hasOwn(payload, 'schemaVersion') ? payload.schemaVersion : 1;
  if (version !== 1 && version !== 2) throw Error('Неподдерживаемая версия сохранённого результата Runner.');
  const hasNative = Object.hasOwn(payload, 'nativeExecution');
  check(version === 2 || !hasNative);
  commonResult(payload, version === 2, hasNative);
  if (version === 2) {
    const result = payload as unknown as RunResultV2;
    validateV2(result);
    return { kind: 'v2', result, rawBytes };
  }
  check(!Object.hasOwn(payload, 'expectedSetup') && !Object.hasOwn(payload, 'publicationState') &&
    !Object.hasOwn(payload, 'preflight') && !Object.hasOwn(payload, 'environment') &&
    !Object.hasOwn(payload, 'engineTargets') && !Object.hasOwn(payload, 'enginePlanSha256'));
  return { kind: 'legacy', result: payload as unknown as LegacyRunResult, rawBytes };
}
