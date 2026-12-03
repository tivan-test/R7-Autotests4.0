import { dockerWorkerSource } from './docker-execution';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { relative, sep } from 'node:path';
import { test, type Browser, type BrowserContext, type BrowserServer, type TestInfo } from '@playwright/test';
import packageInfo from '@playwright/test/package.json';
import { browserProfile, verifiedYandexExecutableKey } from './browsers';
import { observeAttemptBrowser } from './browser-environment';
import {
  attemptPlaywrightVersion, isAttemptTestId, maxAttemptProcesses, phaseEvidenceAnnotation, phaseEvidenceKey, readPhaseEnvelope,
  type AttemptProcessObservation, type PhaseEnvelope, type WorkerAttemptObservation,
} from './phase-attempt-evidence';
import { browserIdForProject } from './selection';
import { annotateNativeAttempt } from './native-execution';

type Launch = Pick<ChildProcess, 'pid' | 'spawnfile' | 'exitCode' | 'signalCode'>;
type Attempt = {
  observation: WorkerAttemptObservation;
  annotation: TestInfo['annotations'][number];
  browsers: WeakMap<Browser, number>;
};
type NativeToken = { attempt: Attempt; index: number; browser?: Browser };
type NativeBinding = { token: NativeToken; child: Launch | undefined };
const nativeLaunchScope = new AsyncLocalStorage<{ token: NativeToken; profile: string }>();
const localRequire = createRequire(import.meta.url);
const attempts = new WeakMap<TestInfo, Attempt>();
const native = new WeakMap<Browser, NativeBinding>();
let installed: { phase: PhaseEnvelope; workerIndex: number } | undefined;

function currentAttempt(): Attempt | undefined {
  if (!installed) return;
  const info = test.info();
  if (info.workerIndex !== installed.workerIndex) return;
  const previous = attempts.get(info);
  if (previous) return previous;
  const project = info.project.name;
  const browserId = browserIdForProject(project);
  const setup = project !== browserId;
  if (setup !== installed.phase.phase.startsWith('setup-') || (setup && installed.phase.phase !== project)) return;
  const caseId = /^(?:SM|RG)-\d{4}(?= )/.exec(info.title)?.[0];
  const file = relative(info.project.testDir, info.file).split(sep).join('/');
  if (!caseId || !file || file.startsWith('../') || !isAttemptTestId(info.testId)) return;
  const entry = (info as TestInfo & { _requireFile?: string })._requireFile;
  const dockerSourceSha256 = entry === info.file ? dockerWorkerSource(info.file, file) : undefined;
  const observation: WorkerAttemptObservation = {
    ...(dockerSourceSha256 && { dockerSourceSha256 }),
    key: { ...installed.phase, project, testId: info.testId, workerIndex: info.workerIndex, retry: info.retry }, caseId, file,
    observedAt: new Date().toISOString(), processes: [],
    runtime: { os: process.platform, arch: process.arch, playwrightVersion: packageInfo.version },
  };
  const annotation = { type: phaseEvidenceAnnotation, description: JSON.stringify(observation) };
  info.annotations.push(annotation);
  const attempt = { observation, annotation, browsers: new WeakMap<Browser, number>() };
  attempts.set(info, attempt);
  annotateNativeAttempt(info, observation.key, caseId);
  return attempt;
}

function mark(attempt: Attempt, index: number, state: AttemptProcessObservation): void {
  attempt.observation.processes[index] = state;
  attempt.annotation.description = JSON.stringify(attempt.observation);
}

function recordUnknownBrowser(attempt: Attempt, role: 'worker' | 'native-picker'): void {
  const index = attempt.observation.processes.length;
  if (index <= maxAttemptProcesses) mark(attempt, index, { ordinal: index + 1, role, status: 'unknown', reason: 'process-unconfirmed' });
}

function localBrowserOptions(browser: Browser): {
  userDataDir?: string;
  browserProcess?: {
  process: ChildProcess; close(): Promise<void>; kill(): Promise<void>;
  };
} | undefined {
  if (packageInfo.version !== attemptPlaywrightVersion) return;
  const internal = browser as Browser & {
    _connection?: { toImpl?: (object: Browser) => { options?: { userDataDir?: string; browserProcess?: {
      process: ChildProcess; close(): Promise<void>; kill(): Promise<void>;
    } } } | undefined };
  };
  return internal._connection?.toImpl?.(browser)?.options;
}

export function localBrowserProcess(browser: Browser) { return localBrowserOptions(browser)?.browserProcess; }

function observe(context: BrowserContext): void {
  try {
    const browser = context.browser();
    const scope = nativeLaunchScope.getStore();
    const scoped = scope && browser && localBrowserOptions(browser)?.userDataDir === scope.profile ? scope.token : undefined;
    const attempt = scoped?.attempt ?? currentAttempt();
    if (!attempt) return;
    if (!browser) return recordUnknownBrowser(attempt, 'worker');
    if (scoped && !scoped.browser) {
      scoped.browser = browser;
      native.set(browser, { token: scoped, child: localBrowserProcess(browser)?.process });
    }
    if (attempt.browsers.has(browser)) return;
    const binding = native.get(browser);
    const nativeIndex = binding?.token.attempt === attempt ? binding.token.index : undefined;
    const index = nativeIndex ?? attempt.observation.processes.length;
    const role = binding ? 'native-picker' : 'worker';
    if (index >= maxAttemptProcesses) return recordUnknownBrowser(attempt, role);
    const entry = { ordinal: index + 1, role } as const;
    attempt.browsers.set(browser, index);
    mark(attempt, index, { ...entry, status: 'pending' });
    const launch = binding ? (nativeIndex === undefined ? undefined : binding.child) : localBrowserProcess(browser)?.process;
    const id = browserIdForProject(attempt.observation.key.project);
    const profile = browserProfile(id, { R7_YANDEX_EXECUTABLE: process.env[verifiedYandexExecutableKey] });
    if (browser.browserType().name() !== profile.engine) {
      mark(attempt, index, { ...entry, status: 'unknown', reason: 'browser-engine-mismatch' });
      return;
    }
    if (!launch || !browser.isConnected()) {
      mark(attempt, index, { ...entry, status: 'unknown', reason: 'process-unconfirmed' });
      return;
    }
    const engineVersion = browser.version();
    // Keep the actual TestInfo record. A late result can never replace a retry's observation.
    const finish = (state: AttemptProcessObservation) => {
      try {
        if (attempt.observation.processes[index].status === 'pending') mark(attempt, index, state);
      } catch { /* A failure recording evidence cannot become an unhandled test error. */ }
    };
    const deadline = setTimeout(() => finish({ ...entry, status: 'unknown', reason: 'observation-incomplete' }), 1_500);
    deadline.unref();
    void observeAttemptBrowser(profile, role, engineVersion, launch).then(observed => {
      if (!observed) finish({ ...entry, status: 'unknown', reason: 'process-unconfirmed' });
      else if ('osImage' in observed) finish({ ...entry, ...observed, status: 'unknown', reason: 'guest-main-unverified' });
      else finish({ ...entry, ...observed, status: 'verified' });
    }, () => {
      finish({ ...entry, status: 'unknown', reason: 'process-unconfirmed' });
    }).finally(() => clearTimeout(deadline));
  } catch { /* An unsupported observer must not interfere with context creation. */ }
}

export function observeNativeLaunch<T>(token: NativeToken | undefined, profile: string, launch: () => Promise<T>): Promise<T> {
  return token ? nativeLaunchScope.run({ token, profile }, launch) : launch();
}

export function installAttemptEvidence(): void {
  if (installed || packageInfo.version !== attemptPlaywrightVersion) return;
  const phase = readPhaseEnvelope(process.env[phaseEvidenceKey]);
  const rawWorkerIndex = process.env.TEST_WORKER_INDEX;
  const workerIndex = Number(rawWorkerIndex);
  if (!phase || !rawWorkerIndex || !/^\d+$/.test(rawWorkerIndex) || !Number.isSafeInteger(workerIndex)) return;
  try {
    if (localRequire('playwright-core/package.json').version !== attemptPlaywrightVersion) return;
    const core = localRequire('playwright-core') as {
      _instrumentation?: { addListener?: (listener: { runAfterCreateBrowserContext: typeof observe }) => void };
    };
    if (typeof core._instrumentation?.addListener !== 'function') return;
    core._instrumentation.addListener({ runAfterCreateBrowserContext: observe });
    installed = { phase, workerIndex };
  } catch { /* Missing private API leaves evidence unknown. */ }
}

export function beginNativeBrowserObservation(): NativeToken | undefined {
  try {
    const attempt = currentAttempt();
    if (!attempt) return;
    const index = attempt.observation.processes.length;
    if (index >= maxAttemptProcesses) {
      recordUnknownBrowser(attempt, 'native-picker');
      return;
    }
    mark(attempt, index, { ordinal: index + 1, role: 'native-picker', status: 'pending' });
    return { attempt, index };
  } catch { return undefined; }
}

export function bindNativeBrowser(token: NativeToken | undefined, browser: Browser, server: BrowserServer): void {
  if (token) {
    try { native.set(browser, { token, child: server.process() }); }
    catch { /* The native picker remains usable without process evidence. */ }
  }
}
