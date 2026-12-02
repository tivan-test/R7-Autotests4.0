import type { JSONReport, JSONReportSpec, JSONReportSuite } from '@playwright/test/reporter';
import type { DockerImageProof } from './docker-execution';
import type { TranslatedAttemptProcess } from './browser-environment';
import { nativeAnnotation, nativeInput, readNativeAttempt, type NativeLaunch } from './native-execution';
import { rosettaImageLabel } from './browser-process-image';
import { browserProjectIds, browserIdForProject, setupProjectName } from './selection';
import type { BrowserId } from './browsers';
import { attemptSourceFact, type AttemptSourceFact, type PhaseSourceBoundary } from './attempt-source-evidence';
import { attemptRevisionFact, isAttemptBrowserVersion, matchesAttemptBrowserIdentity,
  type AttemptProcessRole, type AttemptRevisionFact, type BrowserRuntime, type PhaseRevisionBoundary, type VerifiedAttemptProcess } from './browser-evidence';

export const phaseEvidenceKey = 'R7_ATTEMPT_PHASE';
export const phaseEvidenceAnnotation = 'r7-browser-attempt-v1';
export const attemptPlaywrightVersion = '1.64.1';
export const maxAttemptProcesses = 16;

export type PhaseEnvelope = { operationId: string; phase: string };
export type AttemptKey = PhaseEnvelope & { project: string; testId: string; workerIndex: number; retry: number };
export type PhasePair = { id: string; file: string; project: string };
type ProcessEntry = { ordinal: number; role: AttemptProcessRole };
type UnknownProcessReason = 'process-unconfirmed' | 'browser-engine-mismatch' | 'observation-incomplete';
export type AttemptProcessObservation = ProcessEntry & (
  | { status: 'pending' }
  | { status: 'unknown'; reason: UnknownProcessReason }
  | ({ status: 'unknown'; reason: 'guest-main-unverified' } & TranslatedAttemptProcess)
  | ({ status: 'verified' } & VerifiedAttemptProcess)
);
export type WorkerAttemptObservation = {
  key: AttemptKey;
  caseId: string;
  file: string;
  observedAt: string;
  dockerSourceSha256?: string;
  processes: AttemptProcessObservation[];
  runtime: Pick<BrowserRuntime, 'os' | 'arch' | 'playwrightVersion'>;
};
export type PhaseAttemptFact = {
  key: AttemptKey;
  caseId: string;
  file: string;
  requestedBrowser: BrowserId;
  observedAt: string | null;
  processes: Exclude<AttemptProcessObservation, { status: 'pending' }>[];
  processReason?: 'annotation-invalid' | 'observation-missing' | 'duplicate-attempt';
  runtime: Omit<BrowserRuntime, 'codeRevision'>;
  source: AttemptSourceFact;
  revision: AttemptRevisionFact;
};

export function readPhaseEnvelope(raw: string | undefined): PhaseEnvelope | undefined {
  try {
    const input = raw && JSON.parse(raw);
    if (!input || typeof input.operationId !== 'string' || typeof input.phase !== 'string' ||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(input.operationId)) return;
    if (!/^products-\d{4,}$/.test(input.phase) && !browserProjectIds.some(id => setupProjectName(id) === input.phase)) return;
    return { operationId: input.operationId, phase: input.phase };
  } catch { return undefined; }
}

function* specs(suites: JSONReportSuite[]): Generator<JSONReportSpec> {
  for (const suite of suites) {
    yield* suite.specs;
    yield* specs(suite.suites ?? []);
  }
}

export const isAttemptTestId = (value: unknown): value is string => typeof value === 'string' && /^[a-f\d]{20}-[a-f\d]{20}$/.test(value);
function isCanonicalUtc(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}
const isPid = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const sameKey = (left: AttemptKey | undefined, right: AttemptKey) => left?.operationId === right.operationId &&
  left.phase === right.phase && left.project === right.project && left.testId === right.testId &&
  left.workerIndex === right.workerIndex && left.retry === right.retry;

function readObservation(raw: string, key: AttemptKey, pair: PhasePair, browserId: BrowserId, runtime: BrowserRuntime) {
  try {
    if (raw.length > 16_384) return;
    const input = JSON.parse(raw) as WorkerAttemptObservation | null;
    if (!input || !sameKey(input.key, key) || input.caseId !== pair.id || input.file !== pair.file ||
        !isCanonicalUtc(input.observedAt) ||
        input.runtime?.os !== runtime.os || input.runtime.arch !== runtime.arch ||
        input.runtime.playwrightVersion !== runtime.playwrightVersion || runtime.playwrightVersion !== attemptPlaywrightVersion ||
        !Array.isArray(input.processes) || input.processes.length < 1 || input.processes.length > maxAttemptProcesses) return;
    const processes: PhaseAttemptFact['processes'] = [];
    for (const [index, item] of input.processes.entries()) {
      if (!item || item.ordinal !== index + 1 || !['worker', 'native-picker'].includes(item.role)) return;
      const { ordinal, role } = item;
      if (item.status === 'pending' || item.status === 'unknown') {
        if (item.status === 'unknown' && item.reason === 'guest-main-unverified') {
          if (runtime.os !== 'linux' || item.osImage !== rosettaImageLabel ||
              !isPid(item.launchPid) || !isAttemptBrowserVersion(item.engineVersion)) return;
          processes.push({ ordinal, role, status: 'unknown', reason: item.reason, osImage: rosettaImageLabel,
            launchPid: item.launchPid, engineVersion: item.engineVersion });
          continue;
        }
        const reason = item.status === 'pending' ? 'observation-incomplete' : item.reason;
        if (!['observation-incomplete', 'process-unconfirmed', 'browser-engine-mismatch'].includes(reason)) return;
        processes.push({ ordinal, role, status: 'unknown', reason });
        continue;
      }
      if (item.status !== 'verified' || !isPid(item.launchPid) || !isPid(item.browserPid) ||
          !matchesAttemptBrowserIdentity(item, browserId, role, runtime.os, runtime.arch)) return;
      const { actualBrowser, engine, channel, browserPid, launchPid, browserVersion, engineVersion, product, build, image, versionSource } = item;
      processes.push({ ordinal, role, status: 'verified', actualBrowser, engine, ...(channel && { channel }), browserPid, launchPid,
        browserVersion, engineVersion, product, ...(build && { build }), image, versionSource });
    }
    if (processes.filter(p => p.role === 'worker').length !== 1) return;
    const verifiedPids = processes.flatMap((p) => p.status === 'verified' ? [p.browserPid] : []);
    if (new Set(verifiedPids).size !== verifiedPids.length) return;
    const dockerSha = input.dockerSourceSha256;
    return { observedAt: input.observedAt, processes,
      dockerSha: typeof dockerSha === 'string' && /^[a-f0-9]{64}$/.test(dockerSha) ? dockerSha : undefined };
  } catch { return undefined; }
}

type NativePhaseCandidate = { cliPid: number; workerPid: number; source: AttemptSourceFact };
export type NativePhaseCapture = {
  launch: Pick<NativeLaunch, 'launchRef' | 'root' | 'control' | 'bun' | 'worker' | 'packageRoots' | 'scope'>;
  cliPid: number;
  candidates: Map<PhaseAttemptFact, NativePhaseCandidate>;
};

export function collectPhaseAttemptFacts(
  envelope: PhaseEnvelope, report: JSONReport, selectedPairs: readonly PhasePair[], runtime: BrowserRuntime,
  sourceBoundary?: PhaseSourceBoundary, revisionBoundary?: PhaseRevisionBoundary, native?: NativePhaseCapture, docker?: DockerImageProof,
): PhaseAttemptFact[] {
  const { codeRevision: _codeRevision, ...observedRuntime } = runtime;
  const revision = attemptRevisionFact(runtime, revisionBoundary);
  const observations: { correlation: string; fact: PhaseAttemptFact; pair: PhasePair; candidate?: NativePhaseCandidate; dockerSha?: string }[] = [];
  const selectedTests = new Set<PhasePair>();
  const ambiguousPairs = new Set<PhasePair>();
  const collected = new Map<string, number>();
  for (const spec of specs(report.suites)) {
    const testId = isAttemptTestId(spec.id) ? spec.id : undefined;
    if (!testId && spec.id !== undefined) spec.id = '';
    const id = /^(?:SM|RG)-\d{4}(?= )/.exec(spec.title)?.[0];
    for (const test of spec.tests) {
      const pair = selectedPairs.find(p => p.id === id && p.project === test.projectName && p.file === spec.file);
      if ((native || docker) && pair) {
        if (selectedTests.has(pair)) ambiguousPairs.add(pair);
        selectedTests.add(pair);
      }
      const input = native && pair ? nativeInput(native.launch, pair) : undefined;
      for (const attempt of test.results) {
        const annotation = attempt.annotations.filter(a => a.type === phaseEvidenceAnnotation);
        const nativeClaims = attempt.annotations.filter(a => a.type === nativeAnnotation);
        attempt.annotations = attempt.annotations.filter(a => a.type !== phaseEvidenceAnnotation && a.type !== nativeAnnotation);
        if (attempt.workerIndex < 0 || !testId) continue;
        const key = { ...envelope, project: test.projectName, testId, workerIndex: attempt.workerIndex, retry: attempt.retry };
        const correlation = JSON.stringify(key);
        collected.set(correlation, (collected.get(correlation) ?? 0) + 1);
        if (!pair) continue;
        const requestedBrowser = browserIdForProject(pair.project);
        const observation = annotation.length === 1 && typeof annotation[0].description === 'string'
          ? readObservation(annotation[0].description, key, pair, requestedBrowser, runtime) : undefined;
        const claim = native && input && nativeClaims.length === 1 && typeof nativeClaims[0].description === 'string'
          ? readNativeAttempt(nativeClaims[0].description, key, pair, native.launch, native.cliPid) : undefined;
        const source = attemptSourceFact(envelope, pair, sourceBoundary);
        const candidate = claim && native && input ? {
          cliPid: native.cliPid, workerPid: claim.workerPid,
          source: claim.sourcePathMatches ? attemptSourceFact(envelope, pair, sourceBoundary, {
            imageSourceSha256: input.sourceSha256, launchRef: native.launch.launchRef,
          }) : source,
        } : undefined;
        observations.push({ correlation, pair, candidate, dockerSha: observation?.dockerSha, fact: { key, caseId: pair.id, file: pair.file, requestedBrowser,
          observedAt: observation?.observedAt ?? null, processes: observation?.processes ?? [],
          ...(observation ? {} : { processReason: annotation.length ? 'annotation-invalid' : 'observation-missing' }),
          runtime: observedRuntime, source, revision,
        } });
      }
      test.annotations = test.annotations.filter(a => a.type !== phaseEvidenceAnnotation && a.type !== nativeAnnotation);
    }
  }
  return observations.map(({ correlation, pair, fact, candidate, dockerSha }) => {
    if (collected.get(correlation) !== 1) return {
      ...fact, observedAt: null, processes: [], processReason: 'duplicate-attempt',
    };
    if (docker && dockerSha && !ambiguousPairs.has(pair) && runtime.runtime === 'docker' && runtime.os === 'linux' &&
        runtime.codeRevision === docker.commit && revisionBoundary?.before === docker.commit && revisionBoundary.after === docker.commit) {
      fact.source = attemptSourceFact(envelope, pair, sourceBoundary, { imageSourceSha256: dockerSha, manifestSha256: docker.manifestSha256 });
      if (fact.source.status === 'verified') fact.revision = attemptRevisionFact(runtime, revisionBoundary, docker.commit);
    }
    if (candidate && !ambiguousPairs.has(pair)) native?.candidates.set(fact, candidate);
    return fact;
  });
}
