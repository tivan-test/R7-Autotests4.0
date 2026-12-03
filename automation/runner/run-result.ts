import type { NativeExecution } from './native-execution';
import { webPcTests } from '../catalog/entries';
import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative } from 'node:path';
import type { JSONReport, JSONReportSpec, JSONReportSuite, JSONReportTest, JSONReportTestResult, JSONReportTestStep } from '@playwright/test/reporter';
import { readCurrentSnapshot } from './backup';
import { engineSelectionLabel, type EngineTargets } from './engine-targets';
import { redact, redactTestTitle } from './env';
import { runReportName } from './report-name';
import type { FirstFailure } from './failure-reporter';
import { browserProjectIds, isKnownProjectName, isSetupProjectName, setupProjectName } from './selection';
import type { PreparationFact } from './preparation';
import { CLEANUP_FAILURE } from './test-cleanup';
import { compatibleYandexTuple } from './browser-environment';
import type { BrowserAvailability, BrowserRuntime } from './browser-evidence';
import type { YandexCompatibility } from './browsers';
import { isAttemptTestId, type PhaseAttemptFact } from './phase-attempt-evidence';
import {
  attemptFactLabel, classifyPair, isVersion2, isVersion2Attempt, isVersion2Pair, pairFactLabel, pairSummary,
  type AttemptV2, type BrowserResultV2, type Preflight, type RunResultV2,
} from './saved-run-result';

export type TestPair = { id: string; project: string; file: string };
type Plan = {
  setupId: 'SM-0000'; setupFile: string; setupProjects?: readonly string[]; expected: TestPair[]; expectedProductIds: string[]; browsers: string[];
  engineTargets?: EngineTargets;
};
type AttemptStatus = 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
type PairStatus = AttemptStatus | 'blocked' | 'missing';
export type Attempt = {
  number: number; status: AttemptStatus; startTime: string; ms: number; step: string; error: string;
  reason?: string; expectation?: string; cleanupErrors: string[]; artifacts: string[];
};
export type BrowserResult = {
  role: 'setup' | 'product'; file: string; title: string; status: PairStatus; reason?: string;
  passed: boolean; flaky: boolean; retryCount: number; ms: number; step: string; error: string; shots: string[];
  registryRowId?: string; expectation?: string; outsidePlan?: true; attempts: Attempt[];
};

export type RunResult = {
  experimental?: true;
  operationId: string; finished: boolean; docId: number; journal: string; published: boolean;
  codeRevision: string | null; startedAt: string; finishedAt: string; stand: string | null;
  setupId: 'SM-0000'; browsers: string[]; expected: TestPair[]; expectedProductIds: string[]; executedProductIds: string[];
  exitCode: number; playwrightExitCode: number | null; signal: string | null;
  outcome: 'passed' | 'failed' | 'incomplete'; diagnostics: string[];
  preparation?: PreparationFact[];
  registry: { snapshot?: string; exportedAt?: string; uncheckedIds: string[]; reason?: string };
  tests: Record<string, Record<string, BrowserResult>>;
  unmatchedTests: { id: string | null; project: string; test: BrowserResult }[];
};

export function allSpecs(suites: JSONReportSuite[]): JSONReportSpec[] {
  return suites.flatMap(suite => [...suite.specs, ...allSpecs(suite.suites ?? [])]);
}

function validError(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { message, value: serialized } = value as { message?: unknown; value?: unknown };
  return optionalString(message) && optionalString(serialized);
}

const optionalString = (value: unknown): boolean => value === undefined || typeof value === 'string';
const validErrors = (errors: unknown): boolean => Array.isArray(errors) && errors.every(validError);

function validSteps(steps: unknown): boolean {
  return steps === undefined || (Array.isArray(steps) && steps.every(step =>
    step && typeof step.title === 'string' && (step.error === undefined || validError(step.error)) && validSteps(step.steps)));
}

const validAnnotations = (annotations: unknown): boolean => Array.isArray(annotations) && annotations.every(annotation =>
  annotation && typeof annotation.type === 'string' &&
  (annotation.description === undefined || typeof annotation.description === 'string'));

const statuses: readonly AttemptStatus[] = ['passed', 'failed', 'timedOut', 'skipped', 'interrupted'];

export function parsePlaywrightReport(stdout: string): JSONReport {
  if (!stdout.trim()) throw Error('Playwright завершился без JSON.');
  try {
    const report = JSON.parse(stdout) as JSONReport;
    if (!Array.isArray(report.suites) || !validErrors(report.errors)) throw Error();
    for (const spec of allSpecs(report.suites)) {
      if (typeof spec.title !== 'string' || typeof spec.file !== 'string' || !Array.isArray(spec.tests)) throw Error();
      for (const test of spec.tests) {
        if (typeof test.projectName !== 'string' || !Array.isArray(test.results) || !validAnnotations(test.annotations) ||
            !statuses.includes(test.expectedStatus)) throw Error();
        for (const result of test.results) {
          if (!Number.isInteger(result.workerIndex) || !Number.isInteger(result.retry) || result.retry < 0 ||
              !statuses.includes(result.status as AttemptStatus) || !validErrors(result.errors) ||
              !validSteps(result.steps) || (result.error !== undefined && !validError(result.error)) ||
              !Array.isArray(result.attachments) || !validAnnotations(result.annotations) ||
              !result.attachments.every(attachment => attachment && typeof attachment.name === 'string' &&
                typeof attachment.contentType === 'string' && optionalString(attachment.path) && optionalString(attachment.body)) ||
              typeof result.startTime !== 'string' || !Number.isFinite(Date.parse(result.startTime)) ||
              !Number.isFinite(result.duration) || result.duration < 0) throw Error();
        }
      }
    }
    return report;
  } catch {
    throw Error('Playwright вернул повреждённый или неполный JSON.');
  }
}

type RegistryRow = { registryRowId: string; expectation?: string };

async function registryLinks(ids: string[]): Promise<{ registry: RunResult['registry']; links: Map<string, RegistryRow> }> {
  const links = new Map<string, RegistryRow>();
  try {
    const { webPc, directory } = await readCurrentSnapshot();
    const idsColumn = webPc.schema.columns.filter(column => column.name === 'ID');
    const expectations = webPc.schema.columns.filter(column => column.name === 'Ожидание');
    if (idsColumn.length !== 1 || expectations.length !== 1) throw Error('В снимке web-pc нужны однозначные столбцы ID и «Ожидание».');
    const uncheckedIds = [];
    for (const id of ids) {
      const matches = webPc.rows.filter(row => row.data[idsColumn[0].id] === id);
      const registered = webPcTests.find(test => test.id === id);
      if (matches.length !== 1 || matches[0].id !== registered?.registryRowId) { uncheckedIds.push(id); continue; }
      const expected = matches[0].data[expectations[0].id];
      links.set(id, { registryRowId: matches[0].id, ...(typeof expected === 'string' && { expectation: redact(expected) }) });
    }
    return { registry: { snapshot: redact(basename(directory)), exportedAt: webPc.exportedAt, uncheckedIds,
      ...(uncheckedIds.length && { reason: 'Для части выбранных ID не подтверждён UUID каталога в снимке web-pc.' }) }, links };
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'Локальный снимок недоступен.'
      : error instanceof Error ? redact(error.message) : 'Не удалось проверить локальный снимок.';
    return { registry: { uncheckedIds: ids, reason }, links };
  }
}

// Links in the saved reports use generated names only. Source attachments may only come from this run.
export function materializeInlinePngs(runDir: string, report: JSONReport, phase = 'final'): string[] {
  if (phase !== 'final' && !isSetupProjectName(phase) && !/^products-\d{4,}$/.test(phase)) throw Error('Некорректная фаза вложений.');
  const errors: string[] = [];
  let pair = 0;
  for (const spec of allSpecs(report.suites)) for (const test of spec.tests) {
    pair++;
    for (const result of test.results) for (const [index, attachment] of result.attachments.entries()) {
      if (attachment.path || attachment.contentType !== 'image/png' || !attachment.body) continue;
      const file = join(runDir, 'artifacts', phase, 'inline-png', `${pair}-${result.retry + 1}-${index + 1}.png`);
      try {
        writeAtomic(file, Buffer.from(attachment.body, 'base64'));
        attachment.path = file;
        delete attachment.body;
      } catch {
        errors.push(`Фаза ${phase}: не удалось сохранить PNG-вложение ${pair}-${result.retry + 1}-${index + 1}.`);
      }
    }
  }
  return errors;
}

export function saveAttachment(runDir: string, pairNumber: number, retry: number, index: number, source: string, contentType: string, phase?: string) {
  if (!isAbsolute(source)) return undefined;
  if (phase !== undefined && !isSetupProjectName(phase) && !/^products-\d{4,}$/.test(phase)) return undefined;
  try {
    const artifactRoot = realpathSync(join(runDir, 'artifacts'));
    const path = realpathSync(source);
    const fromRoot = relative(artifactRoot, path);
    if (!fromRoot || fromRoot === '..' || fromRoot.startsWith('../') || isAbsolute(fromRoot) || !statSync(path).isFile()) return undefined;
    const extension = contentType === 'image/png' ? '.png'
      : /^[.][a-z0-9]{1,8}$/.test(extname(path)) ? extname(path) : '';
    const folder = phase ? `phases/${phase}/attachments` : 'attachments';
    const name = `${folder}/${pairNumber}-${retry + 1}-${index + 1}${extension}`;
    mkdirSync(join(runDir, folder), { recursive: true, mode: 0o700 });
    copyFileSync(path, join(runDir, name));
    return name;
  } catch {
    return undefined;
  }
}

function failedStep(steps: JSONReportTestStep[]): JSONReportTestStep | undefined {
  for (const step of steps) {
    if (step.error) return failedStep(step.steps ?? []) ?? step;
  }
}

function skip(test: JSONReportTest, result: JSONReportTestResult | undefined, scrub: (text: string) => string) {
  const annotation = [...(result?.annotations ?? []), ...(test.annotations ?? [])].find(item => item.type === 'skip' || item.type === 'fixme');
  if (!annotation && test.expectedStatus !== 'skipped') return undefined;
  return { reason: annotation?.description?.trim() ? scrub(annotation.description.trim()) : 'Явный пропуск без указанной причины.',
    explained: Boolean(annotation?.description?.trim()) };
}

function summarizeAttempt(result: JSONReportTestResult, diagnostic: FirstFailure | undefined, reason: string | undefined,
  expectation: string | undefined, scrub: (text: string) => string,
  copy: (source: string, index: number, contentType: string) => string | undefined): Attempt {
  const status = result.status as AttemptStatus;
  const step = failedStep(result.steps ?? []);
  const cleanupErrors = [];
  const artifacts = [];
  for (const [index, attachment] of result.attachments.entries()) {
    if (attachment.name === CLEANUP_FAILURE && attachment.contentType === 'application/json' && attachment.body) {
      try {
        const data = JSON.parse(Buffer.from(attachment.body, 'base64').toString('utf8'));
        if (typeof data?.message === 'string') cleanupErrors.push(scrub(data.message));
      } catch { /* An unreadable attachment may still accompany a valid attempt. */ }
    }
    if (attachment.path) {
      const saved = copy(attachment.path, index, attachment.contentType);
      if (saved) artifacts.push(saved);
    }
  }
  const error = diagnostic?.message ?? step?.error?.message ?? step?.error?.value ??
    result.errors.map(item => item.message).filter(Boolean).join('\n');
  const title = scrub(diagnostic?.step ?? step?.title ?? '');
  const stepNumber = /^(\d+)\./.exec(title)?.[1];
  const expectedStep = stepNumber && expectation?.split(/\r?\n/).find(line =>
    new RegExp(`^\\s*\\d+\\.\\s+После шага ${stepNumber}(?!\\d)`, 'i').test(line));
  return { number: result.retry + 1, status, startTime: result.startTime, ms: result.duration,
    step: title, error: scrub(error || result.error?.message || result.error?.value || ''), cleanupErrors, artifacts,
    ...(reason && { reason }), ...(expectedStep && { expectation: expectedStep.trim() }) };
}

type RunInput = {
  plan: Plan; runDir: string; operationId: string; startedAt: Date; stand: string | null;
  codeRevision?: string | null;
  enginePlanSha256?: string;
  experimental?: true;
  redactPaths?: readonly string[];
  report?: JSONReport; finished: boolean; playwrightExitCode: number | null; signal: string | null;
  diagnostics: string[]; failures: FirstFailure[];
  blocked?: ReadonlyMap<string,string>; preparation?: PreparationFact[];
  interruptedPairs?: ReadonlySet<string>;
  environment?: BrowserRuntime;
  browserAvailability?: readonly BrowserAvailability[];
  publicationState?: RunResultV2['publicationState'];
  nativeExecution?: NativeExecution;
  phaseTests?: WeakMap<JSONReportTest, PhaseTestAssociation>;
  yandexCompatibility?: readonly YandexCompatibility[];
};

export type PhaseTestAssociation = {
  phase: string;
  selected: boolean;
  attempts: ReadonlyMap<JSONReportTestResult, { evidence?: PhaseAttemptFact; duplicateKey?: true }>;
};

function storedPreflight(availability: BrowserAvailability, scrub: (text: string) => string): Preflight {
  const { id } = availability;
  if (availability.status === 'blocked') return { id, status: 'blocked', reason: scrub(availability.reason) };
  const { product, engine, engineVersion, browserVersion, channel, build } = availability.evidence;
  return { id, status: 'available', product, engine, engineVersion, browserVersion,
    ...(channel && { channel }), ...(build && { build }) };
}

function storedAttempt(input: RunInput, result: JSONReportTestResult, rawId: unknown, phaseTest: PhaseTestAssociation | undefined,
  fileVisible: boolean, planned: boolean, detail: Attempt): AttemptV2 {
  const association = phaseTest?.attempts.get(result);
  const testId = isAttemptTestId(rawId) ? rawId : null;
  const source = fileVisible ? association?.evidence : undefined;
  const evidence = source && input.nativeExecution && !planned && source.revision.confirmed ? {
    ...source,
    source: source.source.status === 'verified'
      ? { status: 'unknown' as const, expectedSha256: source.source.expectedSha256, reason: 'source-unobserved' as const }
      : source.source,
    revision: { candidate: source.revision.candidate, confirmed: null, reason: 'revision-unconfirmed' as const },
  } : source ?? null;
  const attempt = { ...detail, startTime: new Date(detail.startTime).toISOString(), retry: result.retry,
    workerIndex: result.workerIndex, testId, phase: phaseTest?.phase ?? null, evidence };
  if (!evidence) return { ...attempt, evidenceMissing: !phaseTest ? 'phase-unavailable'
    : association?.duplicateKey ? 'duplicate-attempt-key' : !phaseTest.selected ? 'phase-pair-unselected'
    : !testId ? 'test-id-unavailable' : 'phase-correlation-unavailable' };
  if (evidence.requestedBrowser !== 'yandex') return attempt;
  const admitted = evidence.processes.flatMap(process => {
    if (process.status !== 'verified') return [];
    const tuple = compatibleYandexTuple({ ...evidence.runtime, browserVersion: process.browserVersion }, input.yandexCompatibility ?? []);
    return tuple ? [tuple] : [];
  });
  return { ...attempt, yandexCompatibility: [...new Map(admitted.map(tuple => [tuple.browserVersion, tuple])).values()] };
}

export async function buildRunResult(input: RunInput): Promise<{ result: RunResultV2; attachments: Map<string, string> }> {
  const inlineErrors = input.report ? materializeInlinePngs(input.runDir, input.report) : [];
  const { plan, runDir, operationId, startedAt, finished, stand, report, playwrightExitCode, signal, failures } = input;
  if (plan.engineTargets && !input.enginePlanSha256) throw Error('Отсутствует SHA-256 плана с выбранными целями реестра.');
  const scrub = (text: string) => redact(text, input.redactPaths);
  const actual = (report ? allSpecs(report.suites) : []).flatMap(spec => spec.tests.map(test => ({
    id: /^(?:SM|RG)-\d{4}(?= )/.exec(spec.title)?.[0] ?? null,
    file: spec.file, project: test.projectName, title: spec.title, testId: spec.id, test, phaseTest: input.phaseTests?.get(test),
  })));
  const setupProjects = plan.setupProjects ?? ['setup'];
  const expectedSetup = setupProjects.map(project => ({ id: plan.setupId, file: plan.setupFile, project }));
  const expected = [...expectedSetup, ...plan.expected];
  const claimed = new Set<typeof actual[number]>();
  const planned = expected.map(pair => {
    const matches = actual.filter(item => (!input.phaseTests || item.phaseTest?.selected) &&
      item.id === pair.id && item.file === pair.file && item.project === pair.project);
    const match = matches.length === 1 ? matches[0] : undefined;
    if (match) claimed.add(match);
    return { ...pair, match, duplicate: matches.length > 1, planned: true };
  });
  const extra = actual.filter(item => !claimed.has(item) && item.test.results.some(result => result.workerIndex >= 0));
  const assessments = [...planned, ...extra.map(match => ({
    id: match.id, file: match.file, project: match.project, match, duplicate: false, planned: false,
  }))];
  const registryIds = [...new Set([plan.setupId, ...plan.expectedProductIds, ...extra.flatMap(item => item.id ? [item.id] : [])])];
  const { registry, links } = await registryLinks(registryIds);
  const tests: RunResultV2['tests'] = Object.create(null);
  const unmatchedTests: RunResultV2['unmatchedTests'] = [];
  const diagnostics = [...input.diagnostics, ...inlineErrors, ...(report?.errors.map(error => scrub(error.message ?? error.value ?? 'Ошибка Playwright без сообщения.')) ?? [])];
  const attachments = new Map<string, string>();
  const executed = new Set<string>();
  let incomplete = !report || !finished || !!signal;
  let failed = !!playwrightExitCode || !!report?.errors.length;

  for (const [pairIndex, item] of assessments.entries()) {
    const { id, file, project, match, duplicate } = item;
    const role = id === plan.setupId && isSetupProjectName(project) ? 'setup' : 'product';
    const knownProject = isKnownProjectName(project);
    const projectLabel = knownProject ? project : scrub(project);
    const setupProject = plan.setupProjects ? `setup-${project}` : 'setup';
    const setupStatus = tests[plan.setupId]?.[setupProject]?.status;
    const fileLabel = item.planned || (scrub(file) === file && /^(?:[\w.-]+\/)*[\w.-]+$/.test(file) &&
      file.split('/').every(part => part !== '.' && part !== '..')) ? file : '';
    const title = match ? redactTestTitle(match.title, input.redactPaths) : id ?? '';
    const observed = match?.test.results.filter(result => result.workerIndex >= 0) ?? [];
    const final = observed.at(-1);
    const skipped = match && skip(match.test, final, scrub);
    const registryRow = id ? links.get(id) : undefined;
    const ambiguous = actual.some(other => other !== match && other.project === project && other.title === match?.title);
    const attempts = observed.map(attempt => {
      const diagnostic = ambiguous ? undefined : failures.find(entry => entry.project === project && entry.retry === attempt.retry &&
        entry.title === title);
      const detail = summarizeAttempt(attempt, diagnostic, attempt.status === 'skipped' ? skipped?.reason : undefined,
        registryRow?.expectation, scrub, (source, index, contentType) => {
          const saved = saveAttachment(runDir, pairIndex + 1, attempt.retry, index, source, contentType);
          if (saved) attachments.set(source, saved);
          else diagnostics.push(`${id ?? title} · ${projectLabel} · попытка ${attempt.retry + 1}: вложение недоступно в каталоге этого прогона.`);
          return saved;
        });
      return storedAttempt(input, attempt, match?.testId, match?.phaseTest, !!fileLabel, item.planned, detail);
    });
    let status: PairStatus = final?.status ?? 'missing';
    let reason: string | undefined;
    if (id && input.interruptedPairs?.has(`${id}:${project}`) && final && final.retry < 1 && ['failed','timedOut'].includes(status)) {
      status = 'interrupted';
      reason = 'Прогон прерван до предусмотренного повтора. Сохранена только первая неуспешная попытка.';
    }
    const blockedReason = id && (input.blocked?.get(`${id}:${project}`) ??
      (!plan.setupProjects ? input.blocked?.get(id) : undefined));
    if (duplicate) {
      reason = 'Playwright вернул несколько результатов для выбранной пары.';
    } else if (!final && blockedReason) {
      status = 'blocked';
      reason = blockedReason;
    } else if (!final && role === 'product' && setupStatus && ['failed', 'timedOut', 'skipped'].includes(setupStatus)) {
      status = 'blocked';
      reason = `Подготовка ${plan.setupId} не прошла.`;
    } else if (!final && skipped) {
      status = 'skipped';
    } else if (!final) {
      reason = 'Фактическая попытка отсутствует в отчёте Playwright.';
    }
    if (status === 'skipped') {
      reason = skipped?.reason ?? 'Playwright пропустил тест без объяснения.';
      if (!skipped?.explained || role === 'setup' || attempts.some(attempt => ['failed', 'timedOut'].includes(attempt.status))) failed = true;
    }
    if (id && id !== plan.setupId && attempts.some(attempt => attempt.status !== 'skipped')) executed.add(id);
    if (status === 'missing' || status === 'blocked' || status === 'interrupted') incomplete = true;
    if (status === 'failed' || status === 'timedOut') failed = true;
    const passed = status === 'passed';
    const retryCount = Math.max(0, ...observed.map(attempt => attempt.retry));
    const pair = { status, ...(reason && { reason }), ...(!item.planned && { outsidePlan: true as const }), attempts };
    const classification = classifyPair(pair);
    const requestedBrowser = browserProjectIds.find(browser => project === browser || project === setupProjectName(browser)) ?? null;
    const summary: BrowserResultV2 = { ...registryRow, role, file: fileLabel, title, ...pair,
      requestedBrowser, classification, passed, flaky: classification.outcome === 'flaky', retryCount,
      ms: attempts.reduce((duration, attempt) => duration + attempt.ms, 0),
      step: passed ? '' : attempts.at(-1)?.step ?? '', error: passed ? '' : attempts.at(-1)?.error ?? reason ?? '',
      shots: attempts.flatMap(attempt => attempt.artifacts.filter(path => path.endsWith('.png'))) };
    if (!item.planned) {
      failed = true;
      const details = id ? `${id} · ${projectLabel}` : `Некорректный ID у «${title}» · ${projectLabel}`;
      diagnostics.push(`Фактическая попытка вне плана — ${details}, файл ${fileLabel || 'не указан'}.`);
    }
    if (id && knownProject && !Object.hasOwn(tests[id] ?? {}, projectLabel)) {
      (tests[id] ??= Object.create(null))[projectLabel] = summary;
    } else {
      unmatchedTests.push({ id, project: projectLabel, test: summary });
    }
  }

  const exitCode = signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : playwrightExitCode || Number(failed || incomplete);
  const { codeRevision: _candidate, ...environment } = input.environment ?? {};
  return { attachments, result: {
    schemaVersion: 2, expectedSetup, environment: input.environment ? environment as RunResultV2['environment'] : null,
    ...(plan.engineTargets && { engineTargets: plan.engineTargets, enginePlanSha256: input.enginePlanSha256 }),
    ...(input.browserAvailability && { preflight: input.browserAvailability.map(item => storedPreflight(item, scrub)) }),
    publicationState: input.publicationState ?? 'local',
    ...(input.nativeExecution && { nativeExecution: input.nativeExecution }),
    operationId, finished, startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(),
    codeRevision: input.codeRevision ?? null, stand,
    ...(input.experimental && { experimental: input.experimental }),
    docId: 0, journal: '', published: false, setupId: plan.setupId, browsers: plan.browsers, expected: plan.expected,
    expectedProductIds: plan.expectedProductIds, executedProductIds: [...executed],
    exitCode, playwrightExitCode, signal, outcome: incomplete ? 'incomplete' : failed ? 'failed' : 'passed',
    ...(input.preparation?.length && { preparation:input.preparation }),
    diagnostics, registry, tests, unmatchedTests,
  } };
}

const markdown = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/[\\`*_[\]~!]/g, '\\$&').replace(/\r\n?|\n/g, '<br>');
const descriptions: Record<PairStatus, string> = {
  passed: 'прошёл', failed: 'упал', skipped: 'пропущен', timedOut: 'превышено время ожидания',
  interrupted: 'прерван', blocked: 'заблокирован', missing: 'попытка отсутствует',
};

function reportMarkdown(result: RunResult | RunResultV2): string {
  const labels = { passed: 'пройден', failed: 'с ошибками', incomplete: 'неполный' };
  const listed = Object.entries(result.tests).flatMap(([id, projects]) =>
    Object.entries(projects).map(([project, test]) => ({ id, project, test })));
  const planned = listed.filter(({ test }) => !test.outsidePlan);
  const passed = planned.filter(({ test }) => test.passed).length;
  const failed = planned.filter(({ test }) => test.status === 'failed' || test.status === 'timedOut').length;
  const lines = [
    '# ' + runReportName(result.startedAt, result.finishedAt), '',
    ...(result.experimental ? ['**Экспериментальный прогон Яндекс Браузера. Публикация в Juxt недоступна.**', ''] : []),
    ...(isVersion2(result) ? pairSummary(result).map(summary => `**${summary}**`)
      : [`**Всего проверок с подготовкой — ${planned.length}. Прошли — ${passed}. Упали — ${failed}. Остальные — ${planned.length - passed - failed}.**`]),
    '', `Операция — ${result.operationId}`,
    isVersion2(result) ? `Кандидат редакции — ${result.codeRevision ?? 'не определён'}` : `Редакция — ${result.codeRevision ?? 'непроверенная'}`,
    `Начало — ${result.startedAt}. Окончание — ${result.finishedAt}.`,
    ...(isVersion2(result) && result.engineTargets
      ? [`Контур — ${markdown(result.stand ?? 'не определён')}.`, engineSelectionLabel(result.engineTargets)]
      : [`Контур — ${markdown(result.stand ?? 'не определён')}. Браузеры — ${result.browsers.join(', ')}.`]),
    `Исход — ${labels[result.outcome]}. Код выхода Runner — ${result.exitCode}.`,
    `Запрошенные ID — ${result.expectedProductIds.join(', ')}.`,
    `ID, проверка которых выполнялась — ${result.executedProductIds.join(', ') || 'нет'}.`,
    `Снимок web-pc — ${result.registry.snapshot ? markdown(result.registry.snapshot) : 'недоступен'}.`,
  ];
  if (isVersion2(result)) lines.push(
    `Код выхода Playwright — ${result.playwrightExitCode ?? 'недоступен'}. Сигнал — ${markdown(result.signal ?? 'нет')}.`,
    result.publicationState === 'local' ? 'Режим сохранения — локальный прогон.' : 'Режим сохранения — с последующей публикацией.');
  if (result.journal) lines.push('', `[Документ прогона в Juxt](${result.journal}) · ${result.published ? 'публикация подтверждена' : 'обновление реестра не завершено'}.`);
  if (result.registry.uncheckedIds.length) lines.push(
    `UUID не проверены для ${result.registry.uncheckedIds.join(', ')}. ${markdown(result.registry.reason ?? '')}`);
  for (const fact of result.preparation ?? []) {
    const label = markdown([fact.role, fact.browserId].filter(Boolean).join(' · '));
    lines.push('', `Подготовка ${label} · ${markdown(fact.step)} — ${markdown(fact.message)}`);
    if (fact.screenshot) lines.push('', `![Подготовка ${label}](${fact.screenshot})`);
  }
  for (const diagnostic of result.diagnostics) lines.push('', `Диагностика прогона — ${markdown(diagnostic)}`);
  for (const { id, project, test } of [...listed, ...result.unmatchedTests]) {
    lines.push('', `## ${markdown(test.title)} · ${markdown(project)}`, '',
      `${test.role === 'setup' ? 'Подготовка' : 'Проверка'} — ${descriptions[test.status]}${test.flaky ? ', нестабильно' : ''}.`);
    if (test.outsidePlan) lines.push('Фактическая запись вне плана.');
    if (test.registryRowId) lines.push(`UUID — ${test.registryRowId}.`);
    if (test.expectation) lines.push(`Ожидание из снимка для теста ${id} — ${markdown(test.expectation)}`);
    if (test.reason) lines.push(markdown(test.reason));
    if (isVersion2(result) && isVersion2Pair(test)) lines.push(markdown(pairFactLabel(test)));
    for (const attempt of test.attempts) {
      lines.push('', `### Попытка ${attempt.number} · ${descriptions[attempt.status]}`, '');
      if (isVersion2(result) && isVersion2Attempt(attempt)) lines.push(markdown(attemptFactLabel(attempt, !!result.engineTargets)));
      if (attempt.step) lines.push(`Шаг — ${markdown(attempt.step)}`);
      if (attempt.expectation) lines.push(`Ожидание шага — ${markdown(attempt.expectation)}`);
      if (attempt.error) lines.push(`Фактически — ${markdown(attempt.error)}`);
      if (attempt.reason) lines.push(markdown(attempt.reason));
      for (const cleanup of attempt.cleanupErrors) lines.push(`Ошибка очистки — ${markdown(cleanup)}`);
      for (const artifact of attempt.artifacts) {
        if (artifact.endsWith('.png')) {
          lines.push('', `![Снимок экрана · ${markdown(id ?? project)} · попытка ${attempt.number}](${artifact})`, '');
        } else {
          lines.push(`[Вложение](${artifact})`);
        }
      }
    }
  }
  return lines.join('\n') + '\n';
}

// Same-directory temporary file and rename, as in the former publication-state writer.
export function writeAtomic(file: string, content: string | Uint8Array): void {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, content, { flag: 'wx', mode: 0o600 });
    renameSync(temp, file);
  } finally { rmSync(temp, { force: true }); }
}

export function saveRunResult(runDir: string, result: RunResult | RunResultV2): void {
  const report = reportMarkdown(result);
  writeAtomic(join(runDir, 'report.md'), report);
  writeAtomic(join(runDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  const content = Bun.markdown.html(report, {
    noHtmlBlocks: true, noHtmlSpans: true, autolinks: false, hardSoftBreaks: true,
  }).replaceAll('&lt;br&gt;', '<br>');
  writeAtomic(join(runDir, 'report.html'), `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${runReportName(result.startedAt, result.finishedAt)}</title>
<style>body{max-width:64rem;margin:2rem auto;padding:0 1rem;font:16px/1.5 system-ui,sans-serif;color:#202124;overflow-wrap:anywhere}h2{margin-top:2rem;border-top:1px solid #ccc;padding-top:1rem}img{display:block;max-width:100%;height:auto}</style>
</head><body><main>${content}</main></body></html>\n`);
}
