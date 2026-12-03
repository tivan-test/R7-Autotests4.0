import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import type { JSONReport, JSONReportTest, JSONReportTestResult } from '@playwright/test/reporter';
import { verifyProductFiles, webPcTests } from '../catalog/entries';
import { prepareAccounts, readPreparedState, verifyPreparedAccount } from './accounts';
import { baseUrl, loadNativeJuxtToken, loadRunnerEnv, redact, redactTestTitle, ROOT, RUN_RUNS, testEnv } from './env';
import { executePreparedPlan, PreparationError, preparationState } from './preparation';
import { ensureSessionLifetime, PRODUCT_PHASE_MS, SESSION_RESERVE_MS, sessionRemainingMs } from './session-lifetime';
import { runPlaywrightProcess as playwright } from './process';
import { finishNativeLaunch, nativeExecution, readNativeLaunch, validateNativeSelection,
  type NativeLaunch, type NativePhaseProcesses } from './native-execution';
import { dockerExecutionStatus } from './docker-execution';
import { registryBrowserColumn, RunJuxt } from './juxt-run';
import { publishSaved, readPublishableArchive, readYandexCompatibility, savedRunDirectory } from './publish-run';
import { firstFailures } from './failure-reporter';
import { collectPhaseAttemptFacts, phaseEvidenceKey, type NativePhaseCapture, type PhaseAttemptFact } from './phase-attempt-evidence';
import { capturePhaseSource, phaseSourceDiskSha256 } from './attempt-source-evidence';
import { allSpecs, buildRunResult, materializeInlinePngs, parsePlaywrightReport, saveAttachment, saveRunResult, writeAtomic, type PhaseTestAssociation } from './run-result';
import { isVersion2, observedAttemptKey, observedEngineLabel } from './saved-run-result';
import { engineProjects, engineSelectionLabel, normalizeEngineTargets } from './engine-targets';
import { runReportName } from './report-name';
import { normalizeBrowsers, requireYandexExecutable, verifiedYandexExecutableKey, type BrowserId } from './browsers';
import {
  checkYandexCompatibility, isYandexBrowserEvidence, probeBrowsers, type ProbeOptions,
} from './browser-environment';
import { attemptRevisionFact, browserRuntime, phaseCodeRevision, type BrowserAvailability, type BrowserRuntime } from './browser-evidence';
import { acquireRunLock, RunLockBusy } from './run-lock';
import { makeRunPlan, setupId, verifyRequiredDiscovery, verifySetupDiscovery, type ProductTest, type RunOptions, type RunPlan } from './planning';
import { isKnownProjectName, normalizeOnly, setupProjectName } from './selection';

export { makeRunPlan } from './planning';

export async function loadProductCatalog(signal?: AbortSignal, launch?: NativeLaunch): Promise<ProductTest[]> {
  signal?.throwIfAborted();
  verifyProductFiles(ROOT);
  const listed = await playwright(['--list', '--project=*', '--reporter=json'], testEnv([]), signal, { launch });
  signal?.throwIfAborted();
  if (listed.code !== 0) throw new Error(listed.stderr.trim() || 'Playwright не смог получить каталог.');
  const report: JSONReport = JSON.parse(listed.stdout);
  const byLocation = new Map<string, ProductTest>();
  for (const spec of allSpecs(report.suites)) {
    const id = /^(SM|RG)-\d{4}(?= )/.exec(spec.title)?.[0];
    const tags = spec.tags.map(tag => '@' + tag);
    if (!id) throw new Error(`Некорректный ID в «${spec.title}»: ${spec.file}.`);
    const key = JSON.stringify([spec.file, spec.line, spec.column, spec.title]);
    const previous = byLocation.get(key);
    const projects = [...(previous?.projects ?? []), ...spec.tests.map(test => test.projectName)];
    byLocation.set(key, { id, title: spec.title, tags, file: spec.file, projects });
  }
  const discovered = [...byLocation.values()];
  verifySetupDiscovery(discovered.filter(test => test.id === setupId));
  const catalog = discovered.filter(test => test.id !== setupId);
  verifyRequiredDiscovery(catalog);
  return catalog;
}

type LocalOptions = { local?: boolean; experimental?: true };

function optionsFromCli(args: string[]): RunOptions & LocalOptions & { list?: boolean; checkEnv?: boolean; resume?: string } {
  const { values, tokens } = parseArgs({
    args,
    tokens: true,
    options: {
      only: { type: 'string', multiple: true },
      ids: { type: 'string' },
      local: { type: 'boolean' },
      publish: { type: 'boolean' },
      'resume-publication': { type: 'string' },
      grep: { type: 'string', short: 'g' },
      browsers: { type: 'string' },
      list: { type: 'boolean' },
      'check-env': { type: 'boolean' },
      'experimental-yandex': { type: 'boolean' },
      'engine-mode': { type: 'boolean' },
    },
  });
  const { only, grep, browsers, list, local, publish, ids } = values;
  const resume = values['resume-publication'];
  const checkEnv = values['check-env'];
  const experimental = values['experimental-yandex'];
  const engineMode = values['engine-mode'];
  const diagnosticChromium = engineMode && browsers?.trim() === 'chromium';
  if (experimental) {
    const selectors = tokens.filter(token => token.kind === 'option' && token.name === 'browsers');
    if (selectors.length !== 1 || browsers !== 'yandex' || !local || publish || engineMode || resume !== undefined) {
      throw Error('--experimental-yandex используется только с одним явным --browsers yandex и --local.');
    }
  }
  if (checkEnv && (list || publish || only !== undefined || ids !== undefined || grep !== undefined)) {
    throw Error('--check-env проверяет браузеры; используйте --browsers без --list, фильтров тестов и публикации.');
  }
  if (local && publish) throw Error('Выберите --publish или --local.');
  if (resume !== undefined && (args.length !== (args[0].includes('=') ? 1 : 2) || !resume)) {
    throw Error('--resume-publication используется отдельно и ожидает UUID прогона.');
  }
  const onlyKind = normalizeOnly(only);
  if (ids !== undefined && (only !== undefined || grep !== undefined)) {
    throw new Error('--ids используется отдельно от --only и -g.');
  }
  if (grep !== undefined && !grep.trim()) throw new Error('Фильтр -g должен быть непустым.');
  return {
    only: onlyKind,
    ids: ids?.split(',').map(value => value.trim()),
    grep: grep === undefined ? undefined : new RegExp(grep),
    ...(engineMode && !diagnosticChromium
      ? { engineTargets: normalizeEngineTargets(browsers) }
      : { browsers: normalizeBrowsers(browsers) }),
    list, checkEnv, local, resume,
    ...(experimental && { experimental: true as const }),
  };
}

// Playwright verifies the selected tests and their locations. Runner determines their display order.
function formatPlanList(plan: RunPlan, report: JSONReport): string {
  const pairs = [
    ...plan.setupProjects.map(project => ({ project, id: plan.setupId, file: plan.setupFile })),
    ...plan.expected,
  ];
  const pairKey = (project: string, file: string) => JSON.stringify([project, file]);
  const discovered = allSpecs(report.suites).flatMap(spec =>
    spec.tests.map(test => [pairKey(test.projectName, spec.file), spec] as const));
  const byPair = new Map(discovered);
  if (discovered.length !== pairs.length || byPair.size !== discovered.length) {
    throw new Error('Список Playwright содержит лишние, пропущенные или повторные пары.');
  }

  const lines = pairs.map(({ project, file, id }) => {
    const spec = byPair.get(pairKey(project, file));
    if (!spec?.title.startsWith(id + ' ')) {
      throw new Error(`В выбранном списке Playwright отсутствует ${id} · ${project} · ${file}.`);
    }
    return `  [${project}] › ${file}:${spec.line}:${spec.column} › ${spec.title}`;
  });
  const files = new Set(pairs.map(pair => pair.file)).size;
  const total = `Total: ${pairs.length} test${pairs.length === 1 ? '' : 's'} in ${files} file${files === 1 ? '' : 's'}`;
  return ['Listing tests:', ...lines, total, ''].join('\n');
}

type Probe = (ids: readonly BrowserId[], options: { signal: AbortSignal; runtime: BrowserRuntime } &
  Pick<ProbeOptions, 'onYandexExecutable'>) => Promise<BrowserAvailability[]>;

function signalExitCode(signal: AbortSignal): number {
  return signal.reason === 'SIGTERM' ? 143 : 130;
}

async function withRunnerSignals(
  action: (signal: AbortSignal, publishing: () => void, lock: () => void) => Promise<number>,
): Promise<number> {
  const controller = new AbortController();
  let release: (() => void) | undefined;
  let publication = false;
  function lock() {
    controller.signal.throwIfAborted();
    release = acquireRunLock(dirname(RUN_RUNS));
  }
  function stop(reason: 'SIGINT' | 'SIGTERM') {
    controller.abort(reason);
    if (publication) {
      // There are no local browser children once publication starts.
      try { release?.(); }
      finally { process.exit(signalExitCode(controller.signal)); }
    }
  }
  const interrupt = () => stop('SIGINT');
  const terminate = () => stop('SIGTERM');
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);
  try {
    const exit = await action(controller.signal, () => { publication = true; }, lock);
    return controller.signal.aborted ? signalExitCode(controller.signal) : exit;
  } catch (error) {
    if (controller.signal.aborted) return signalExitCode(controller.signal);
    throw error;
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', terminate);
    release?.();
  }
}

export function applyBrowserAvailability(plan: RunPlan, availability: readonly BrowserAvailability[],
  blocked: Map<string, string>): RunPlan {
  const unavailable = new Set<BrowserId>();
  for (const result of availability) {
    if (result.status !== 'blocked') continue;
    unavailable.add(result.id);
    blocked.set(`${plan.setupId}:${setupProjectName(result.id)}`, result.reason);
    for (const pair of plan.expected) {
      if (pair.project === result.id) blocked.set(`${pair.id}:${pair.project}`, result.reason);
    }
  }
  const browsers = plan.browsers.filter(id => !unavailable.has(id));
  return { ...plan, browsers, setupProjects: browsers.map(setupProjectName),
    expected: plan.expected.filter(pair => !unavailable.has(pair.project)) };
}

export async function main(args: string[], probe: Probe = probeBrowsers): Promise<number> {
  const launch = readNativeLaunch();
  const options = optionsFromCli(args);
  return withRunnerSignals(async (signal, publishing, lock) => {
    if (options.checkEnv) {
      const environment = browserRuntime();
      const ids = options.engineTargets ? engineProjects(options.engineTargets) : options.browsers;
      const dockerExecution = options.engineTargets && environment.runtime === 'docker' ? dockerExecutionStatus() : undefined;
      const browsers = await probe(ids, { signal, runtime: environment });
      signal.throwIfAborted();
      console.log(JSON.stringify({ environment, browsers, dockerExecution,
        ...(options.engineTargets && { engineTargets: options.engineTargets, selection: engineSelectionLabel(options.engineTargets) }),
      }, null, 2));
      return Number(browsers.some(browser => browser.status === 'blocked'));
    }
    if (options.resume) {
      const dir = savedRunDirectory(options.resume);
      const before = archiveBinding(readPublishableArchive(dir));
      lock();
      const archive = readPublishableArchive(dir);
      const current = archiveBinding(archive);
      if (before.kind !== current.kind || before.operationId !== current.operationId || before.resultSha256 !== current.resultSha256 ||
          before.reportSha256 !== current.reportSha256) throw Error('Исходные файлы Runner изменились во время проверки.');
      if (isVersion2(archive.result) && archive.result.engineTargets) {
        console.log(engineSelectionLabel(archive.result.engineTargets));
        console.log(observedEngineLabel(archive.result));
      }
      printTestOutcome(archive.result);
      loadNativeJuxtToken(launch?.settingsDirectory);
      publishing();
      return await publish(dir, archive, new RunJuxt());
    }
    const plan = makeRunPlan(await loadProductCatalog(signal, launch), options);
    signal.throwIfAborted();
    if (plan.engineTargets) console.log(engineSelectionLabel(plan.engineTargets));
    console.log(`Проекты: ${plan.browsers.join(', ')}. Подготовка: ${plan.setupId}. Продуктовые тесты: ${plan.expectedProductIds.join(', ') || 'не выбраны'}.`);

    if (options.list) {
      const directory = mkdtempSync(join(tmpdir(), 'r7-list-'));
      try {
        const listed = await runSelectedPlaywright(plan, directory, testEnv([]), true, signal, launch);
        signal.throwIfAborted();
        if (listed.stderr) process.stderr.write(redact(listed.stderr));
        const output = listed.code === 0 ? formatPlanList(plan, parsePlaywrightReport(listed.stdout)) : listed.stdout;
        process.stdout.write(redact(output));
        return listed.code;
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    }

    if (launch) validateNativeSelection(launch, [
      ...plan.setupProjects.map(project => ({ id: plan.setupId, file: plan.setupFile, project })),
      ...plan.expected,
    ]);
    lock();
    return runPlan(plan, options, probe, signal, publishing, launch);
  });
}

async function runPlan(plan: RunPlan, { local, experimental }: LocalOptions, probe: Probe, runSignal: AbortSignal,
  publishing: () => void, launch?: NativeLaunch) {
  const startedAt = new Date();
  const operationId = randomUUID();
  const runDir = join(RUN_RUNS, `${startedAt.toISOString().replace(/[:.]/g, '-')}_${operationId}`);
  const preparation = preparationState();
  mkdirSync(runDir, { recursive: true, mode: 0o700 });
  const diagnostics: string[] = [];
  let stand: string | null = null;
  let reply: Awaited<ReturnType<typeof runSelectedPlaywright>> | undefined;
  let report: JSONReport | undefined;
  let aggregateExitCode: number | null = null;
  let childSignal: string | null = null;
  let productPhase = 0;
  const phaseProcesses: NativePhaseProcesses[] = [];
  const interruptedPairs = new Set<string>();
  let finished = false;
  const environment = browserRuntime(process.env, launch?.commit);
  const dockerStatus = plan.engineTargets && environment.runtime === 'docker' ? dockerExecutionStatus() : undefined;
  const docker = dockerStatus?.verified ? dockerStatus : undefined;
  if (dockerStatus && !dockerStatus.verified) diagnostics.push(dockerStatus.reason);
  const nativeCandidates: NativePhaseCapture['candidates'] = new Map();
  const phaseTests = new WeakMap<JSONReportTest, PhaseTestAssociation>();
  const yandexCompatibility = plan.browsers.includes('yandex') ? readYandexCompatibility() : [];
  let browserAvailability: BrowserAvailability[] | undefined;
  const suppliedExecutable = plan.browsers.includes('yandex') ? process.env.R7_YANDEX_EXECUTABLE : undefined;
  let yandexExecutable: string | undefined;
  const redactPaths = suppliedExecutable ? [suppliedExecutable] : [];
  const executableFor = (browserId: BrowserId) => browserId === 'yandex' ? yandexExecutable : undefined;
  let enginePlanSha256: string | undefined;
  function savePlan(browserAvailability?: readonly BrowserAvailability[]) {
    const saved = JSON.stringify({
      operationId, startedAt, codeRevision: environment.codeRevision, browserEnvironment: environment,
      setupId: plan.setupId, setupProjects: plan.setupProjects, expected: plan.expected, browsers: plan.browsers,
      ...(plan.engineTargets && { engineTargets: plan.engineTargets, setupFile: plan.setupFile }),
      ...(experimental && { experimental }),
      ...(browserAvailability && { browserAvailability }),
    }, null, 2) + '\n';
    writeAtomic(join(runDir, 'plan.json'), saved);
    if (plan.engineTargets) enginePlanSha256 = createHash('sha256').update(saved).digest('hex');
  }
  savePlan();
  async function runPhase(browserId: BrowserId, pairs: typeof plan.expected, env: Record<string,string>, phase: 'setup'|'products') {
    const setupProject = setupProjectName(browserId);
    const selected = { ...plan, expected: pairs, browsers: [browserId], setupProjects: [setupProject] };
    const phaseName = phase === 'products' ? `products-${String(++productPhase).padStart(4,'0')}` : setupProject;
    const phaseEnvelope = { operationId, phase: phaseName };
    const browserEnv = browserId === 'yandex'
      ? { ...env, [verifiedYandexExecutableKey]: requireYandexExecutable(yandexExecutable) }
      : env;
    const evidencePairs = phase === 'setup' ? [{ id: plan.setupId, file: plan.setupFile, project: setupProject }] : pairs;
    const before = launch ? null : phaseCodeRevision(environment.runtime);
    const sourceBoundary = capturePhaseSource(ROOT, phaseEnvelope, evidencePairs, webPcTests);
    const childEnv = { ...browserEnv, [phaseEvidenceKey]: JSON.stringify(phaseEnvelope) };
    reply = await runSelectedPlaywright(selected, runDir, childEnv, false, runSignal, launch, phase, phaseName);
    if (sourceBoundary) sourceBoundary.afterSha256 = phaseSourceDiskSha256(ROOT, sourceBoundary.scope);
    const after = launch ? null : phaseCodeRevision(environment.runtime);
    aggregateExitCode = aggregateExitCode || reply.code;
    childSignal ??= reply.signal;
    const interrupted = runSignal.aborted || reply.timedOut || !!reply.signal || reply.code === 130 || reply.code === 143;
    if (interrupted) {
      for (const pair of pairs) interruptedPairs.add(`${pair.id}:${pair.project}`);
      if (phase === 'setup') interruptedPairs.add(`${plan.setupId}:${setupProject}`);
    }
    if (reply.stderr.trim()) diagnostics.push(redact(reply.stderr.trim(), redactPaths));
    if (reply.timedOut) diagnostics.push(`Фаза ${phaseName}: превышен бюджет процесса; тест прерван координатором.`);
    const partial = parsePlaywrightReport(reply.stdout);
    const candidates: NativePhaseCapture['candidates'] = new Map();
    const native = launch && { launch, cliPid: reply.pid, candidates };
    const attemptFacts = collectPhaseAttemptFacts(phaseEnvelope, partial, evidencePairs, environment,
      sourceBoundary, launch ? undefined : { before, after }, native, docker);
    if (native) {
      const workerPids = new Set<number>();
      for (const [fact, candidate] of candidates) {
        nativeCandidates.set(fact, candidate);
        workerPids.add(candidate.workerPid);
      }
      phaseProcesses.push({ phase: phaseName, cliPid: reply.pid, workerPids: [...workerPids] });
    }
    const evidence = new Map<string, PhaseAttemptFact>();
    for (const fact of attemptFacts) {
      if (fact.key.operationId !== operationId || fact.key.phase !== phaseName || fact.requestedBrowser !== browserId) continue;
      const key = observedAttemptKey(operationId, fact.key.project, fact.key);
      if (key) evidence.set(key, fact);
    }
    const keys = new Map<JSONReportTestResult, string>();
    const seen = new Set<string>(), duplicates = new Set<string>();
    const rawTests = allSpecs(partial.suites).flatMap(spec => spec.tests.map(test => {
      const id = /^(?:SM|RG)-\d{4}(?= )/.exec(spec.title)?.[0];
      const selected = evidencePairs.some(pair => pair.id === id && pair.project === test.projectName && pair.file === spec.file);
      for (const attempt of test.results) {
        const key = observedAttemptKey(operationId, test.projectName, { phase: phaseName, testId: spec.id,
          workerIndex: attempt.workerIndex, retry: attempt.retry });
        if (!key) continue;
        if (seen.has(key)) duplicates.add(key);
        seen.add(key);
        keys.set(attempt, key);
      }
      return { test, id, file: spec.file, selected };
    }));
    for (const { test, id, file, selected } of rawTests) {
      const attempts = new Map<JSONReportTestResult, { evidence?: PhaseAttemptFact; duplicateKey?: true }>();
      for (const attempt of test.results) {
        const key = keys.get(attempt);
        if (!key) continue;
        if (duplicates.has(key)) attempts.set(attempt, { duplicateKey: true });
        else if (selected) {
          const fact = evidence.get(key);
          if (fact && fact.caseId === id && fact.file === file) attempts.set(attempt, { evidence: fact });
        }
      }
      phaseTests.set(test, { phase: phaseName, selected, attempts });
    }
    diagnostics.push(...materializeInlinePngs(runDir, partial, phaseName));
    report = report ? mergePhaseReports(report, partial) : partial;
    const paths = new Map<string,string>();
    let pairNumber = 0;
    for (const spec of allSpecs(partial.suites)) for (const test of spec.tests) {
      pairNumber++;
      for (const result of test.results) for (const [index,attachment] of result.attachments.entries()) {
        if (!attachment.path) continue;
        const saved=saveAttachment(runDir,pairNumber,result.retry,index,attachment.path,attachment.contentType,phaseName);
        if (saved) paths.set(attachment.path,saved);
      }
    }
    writeAtomic(join(runDir,'phases',phaseName+'.json'),JSON.stringify({operationId,phase:phaseName,
      codeRevision:environment.codeRevision,exitCode:reply.code,signal:reply.signal,interrupted,evidenceVersion:1,attemptFacts,
      report:JSON.parse(redactPlaywrightReport(partial, paths, redactPaths))},null,2)+'\n');
    if (interrupted) throw Error(`Фаза ${phaseName} прервана; последующие тесты не запускаются.`);
    return partial;
  }
  try {
    browserAvailability = await probe(plan.browsers, {
      signal: runSignal, runtime: environment,
      onYandexExecutable(executable) {
        if (isAbsolute(executable)) {
          yandexExecutable = executable;
          redactPaths.push(executable);
        }
      },
    });
    runSignal.throwIfAborted();
    savePlan(browserAvailability);
    const availability = [...browserAvailability];
    if (plan.browsers.includes('yandex')) {
      const observed = availability.find(browser => browser.id === 'yandex');
      let reason: string | undefined;
      if (observed?.status !== 'blocked') {
        if (!observed || !isYandexBrowserEvidence(observed.evidence) || !yandexExecutable) {
          reason = 'Отсутствует привязка к проверенному исполняемому файлу Яндекс Браузера.';
        } else if (!experimental && !checkYandexCompatibility(observed.evidence, yandexCompatibility)) {
          reason = 'Совместимость Яндекс Браузера с продуктовыми тестами не подтверждена.';
        }
      }
      if (reason) availability.push({ id: 'yandex', status: 'blocked', reason });
    }
    const runnable = applyBrowserAvailability(plan, availability, preparation.blocked);
    await executePreparedPlan(runnable,{
      configure(role) {
        runSignal.throwIfAborted();
        try { return loadRunnerEnv([role], launch?.settingsDirectory); }
        finally {
          try { stand = redact(baseUrl()); } catch { /* Invalid configuration is recorded as a preparation failure. */ }
        }
      },
      async setup(env, browserId) {
        const setup = await runPhase(browserId, [], env, 'setup');
        const entries = allSpecs(setup.suites).filter(spec => spec.file === plan.setupFile && spec.title.startsWith(setupId + ' '))
          .flatMap(spec => spec.tests);
        return !reply?.code && !reply?.signal && !setup.errors.length && entries.length === 1 &&
          entries[0].projectName === setupProjectName(browserId) &&
          entries[0].results.filter(attempt => attempt.workerIndex >= 0).at(-1)?.status === 'passed';
      },
      login: (role, browserId) => prepareAccounts([role], browserId, runSignal, {
        freshLogin: true, runDir, yandexExecutable: executableFor(browserId),
      }),
      async ensure(role, browserId, verify) {
        runSignal.throwIfAborted();
        try {
          const executable = executableFor(browserId);
          const renewed = await ensureSessionLifetime(baseUrl(), {
            read: () => readPreparedState(role, browserId),
            ...(verify && { verify: () => verifyPreparedAccount(role, browserId, runSignal, executable) }),
            renew: () => prepareAccounts([role], browserId, runSignal, { freshLogin: true, runDir, yandexExecutable: executable }),
          });
          if (renewed) console.log(`Сессия П${role} · ${browserId} обновлена перед следующим тестом.`);
        } catch (error) {
          runSignal.throwIfAborted();
          if (error instanceof PreparationError) throw error;
          throw new PreparationError('Проверка сессии', `П${role} · не подтверждена готовность сессии для следующего теста.`);
        }
      },
      ready: (role, browserId) => sessionRemainingMs(readPreparedState(role, browserId), baseUrl()) > SESSION_RESERVE_MS,
      async expiry(browserId) {
        if (environment.runtime !== 'docker' || environment.os !== 'linux') {
          throw new PreparationError('Блокировка квитанции', 'В native не подтверждена совместимая блокировка квитанции RG-0179.');
        }
        const { prepareExpiration } = await import('./expiry');
        return prepareExpiration(browserId, runSignal, executableFor(browserId));
      },
      async products(pairs, env) {
        // Keep the existing redaction context; product fixtures cannot perform trusted preparation.
        const child: Record<string,string> = { ...env, R7_NO_DOTENV:'1' };
        if (pairs.some(pair => pair.id === 'RG-0179') && process.env.R7_W19_EXPIRY_STATE) {
          child.R7_W19_EXPIRY_STATE = process.env.R7_W19_EXPIRY_STATE;
        }
        const pair = pairs[0];
        console.log(`[${plan.expected.indexOf(pair)+1}/${plan.expected.length}] ${pair.id} · ${pair.project}: запуск.`);
        const phase = await runPhase(pair.project, pairs, child, 'products');
        const attempts = allSpecs(phase.suites).flatMap(spec => spec.tests).flatMap(test =>
          phaseTests.get(test)?.selected ? test.results.filter(result => result.workerIndex >= 0) : []);
        console.log(`${pair.id} · ${pair.project}: ${attempts.at(-1)?.status ?? 'нет результата'}, попыток ${attempts.length}.`);
      },
    },preparation,runSignal);
    finished = !!reply;
  } catch (error) {
    diagnostics.push(redact(error instanceof Error ? error.message : String(error), redactPaths));
  }

  const confirmation = launch && await finishNativeLaunch(launch, operationId, phaseProcesses, runSignal);
  if (confirmation && launch) {
    for (const [fact, candidate] of nativeCandidates) {
      if (confirmation.workers.some(worker => worker.phase === fact.key.phase &&
          worker.cliPid === candidate.cliPid && worker.workerPid === candidate.workerPid)) {
        fact.source = candidate.source;
        fact.revision = attemptRevisionFact(environment, undefined, launch.commit);
      }
    }
  }
  const execution = launch && nativeExecution(launch, operationId, [
    ...plan.setupProjects.map(project => ({ id: plan.setupId, file: plan.setupFile, project })),
    ...plan.expected,
  ], confirmation);
  const signal = (runSignal.reason as string | undefined) ?? childSignal;
  const interruption = (value: string) => 'Прогон прерван сигналом ' + value + '.';
  if (signal) diagnostics.push(interruption(signal));
  const failures = firstFailures(join(runDir, 'first-failure.jsonl'));
  if (!report) for (const failure of failures) {
    diagnostics.push(redact(`${failure.title} · ${failure.project} · попытка ${failure.retry + 1}. ${failure.step}: ${failure.message}`, redactPaths));
  }
  const { result, attachments } = await buildRunResult({
    plan, runDir, operationId, startedAt, stand, report, ...preparation, finished: finished && !signal,
    codeRevision: environment.codeRevision, enginePlanSha256, experimental, redactPaths,
    playwrightExitCode: aggregateExitCode, signal, diagnostics, failures, interruptedPairs,
    environment, browserAvailability, phaseTests, yandexCompatibility, nativeExecution: execution, publicationState: local ? 'local' : 'deferred',
  });
  if (runSignal.aborted && result.signal !== runSignal.reason) {
    // The local registry read in buildRunResult can also yield to a signal before saving.
    result.signal = runSignal.reason;
    result.finished = false;
    result.outcome = 'incomplete';
    result.exitCode = signalExitCode(runSignal);
    result.diagnostics.push(interruption(runSignal.reason));
  }
  saveRunResult(runDir, result);
  if (result.engineTargets) console.log(observedEngineLabel(result));
  if (report) writeAtomic(join(runDir, 'playwright.json'), redactPlaywrightReport(report, attachments, redactPaths) + '\n');
  if (result.exitCode) {
    console.error(`Исход прогона — ${result.outcome === 'incomplete' ? 'неполный' : 'с ошибками'}.`);
    for (const diagnostic of result.diagnostics) console.error(diagnostic.split('\n')[0]);
    for (const [id, projects] of Object.entries(result.tests)) {
      for (const [project, test] of Object.entries(projects)) {
        const reason = test.reason || test.error;
        if (reason) console.error(`${id} · ${project} — ${reason.split('\n')[0]}`);
      }
    }
  }
  console.log(`Материалы прогона: ${runDir}`);
  if (runSignal.aborted) return signalExitCode(runSignal);
  if (!local && !result.signal) {
    try {
      const archive = readPublishableArchive(runDir);
      printTestOutcome(archive.result);
      loadNativeJuxtToken(launch?.settingsDirectory);
      publishing();
      const publicationExit = await publish(runDir, archive, new RunJuxt());
      return result.exitCode || publicationExit;
    } catch (error) {
      console.error('Публикация Juxt не завершена:', redact(error instanceof Error ? error.message : String(error)));
      console.error(`Сохранённая операция — ${operationId}.`);
      return result.exitCode || 1;
    }
  }
  return result.exitCode;
}

type PublishableArchive = ReturnType<typeof readPublishableArchive>;

function archiveBinding(archive: PublishableArchive) {
  const { operationId, resultSha256, reportSha256 } = archive.publication;
  return { kind: archive.kind, operationId, resultSha256, reportSha256 };
}

function printTestOutcome(result: PublishableArchive['result']) {
  const outcome = { passed: 'пройден', failed: 'с ошибками', incomplete: 'неполный' }[result.outcome];
  console.log(`Прогон ${runReportName(result.startedAt, result.finishedAt)}. Исход — ${outcome}, код выхода тестов — ${result.exitCode}.`);
}

async function publish(dir: string, archive: PublishableArchive, client: RunJuxt) {
  const { url, confirmed, newer, deferred, pairs } = await publishSaved(dir, client, undefined, {
    runnerLockHeld: true, binding: archiveBinding(archive),
  });
  console.log(`Отчёт в Juxt: ${url}. Подтверждено пар реестра: ${confirmed}.`);
  if (newer.length) console.log(`В реестре сохранены более свежие результаты: ${newer.join(', ')}.`);
  const engineMode = isVersion2(archive.result) && archive.result.engineTargets;
  for (const pair of pairs ?? []) {
    if (pair.state === 'conflict' || pair.state === 'deferred')
      console.error(`${pair.id} · ${engineMode ? registryBrowserColumn(pair.browser) : pair.browser} — ${pair.state === 'conflict' ? 'конфликт' : 'отложено'}. ${pair.outcome}${pair.endedAt ? ' · ' + pair.endedAt : ''}. ${redact(pair.reason)}`);
  }
  return Number(Object.keys(deferred).length > 0);
}

export function redactPlaywrightReport(report: JSONReport, artifacts = new Map<string, string>(),
  redactPaths?: readonly string[]): string {
  const sourcePaths = [...new Set([ROOT, realpathSync(ROOT)])];
  const scrub = (input: string) => redact(sourcePaths.reduce((value, path) => value.replaceAll(path + '/', ''), input), redactPaths);
  return JSON.stringify(report, function (key, value) {
    if (typeof value !== 'string') return value;
    // Preserve Playwright's known identifiers and outcomes when a short credential overlaps them.
    if (key === 'title') return redactTestTitle(value, redactPaths);
    if (['projectId', 'projectName'].includes(key) && isKnownProjectName(value)) return value;
    if (['status', 'expectedStatus'].includes(key) &&
        /^(?:passed|failed|timedOut|skipped|interrupted|expected|unexpected|flaky)$/.test(value)) return value;
    if (key === 'path' && typeof this?.contentType === 'string') return artifacts.get(value);
    if (key === 'buffer' || (key === 'body' && typeof this?.contentType === 'string')) {
      // Body is opaque binary unless the attachment declares itself as text.
      if (key === 'body' && !/^(?:text\/|application\/json)/i.test(this.contentType)) return undefined;
      const decoded = Buffer.from(value, 'base64').toString('utf8');
      const masked = scrub(decoded);
      return masked === decoded ? value : Buffer.from(masked).toString('base64');
    }
    return scrub(value);
  }, 2);
}

// Playwright cleans each output directory on startup. Both phases retain their
// own artifacts and first-failure rows in a single operation.
function mergePhaseReports(setup: JSONReport, products: JSONReport): JSONReport {
  const stats = { ...setup.stats };
  for (const key of ['expected','unexpected','flaky','skipped'] as const) stats[key] += products.stats[key];
  stats.duration = Date.parse(products.stats.startTime) + products.stats.duration - Date.parse(stats.startTime);
  return { ...setup, suites:[...setup.suites,...products.suites], errors:[...setup.errors,...products.errors], stats };
}

async function runSelectedPlaywright(
  plan: RunPlan, directory: string, env: Record<string, string>,
  list = false, signal?: AbortSignal, launch?: NativeLaunch, phase?: 'setup'|'products', phaseName: string | undefined = phase,
) {
  const testList = join(directory, phaseName ? `playwright-${phaseName}.txt` : 'playwright-tests.txt');
  const setupOnly = !plan.expected.length;
  const selectedProjects = setupOnly ? plan.setupProjects : plan.browsers;
  const tests = setupOnly ? plan.setupProjects.map(project => ({ project, file: plan.setupFile })) : plan.expected;
  writeFileSync(testList, tests.map(({ project, file }) => `[${project}] › ${file}`).join('\n') + '\n');
  const reporter = join(ROOT, 'automation/runner/failure-reporter.ts');
  return playwright([
    ...selectedProjects.map(project => `--project=${project}`),
    `--test-list=${testList}`,
    `--output=${join(directory, 'artifacts', phaseName ?? '')}`,
    ...(phase === 'products' ? ['--no-deps'] : []),
    '--workers=1', '--retries=1',
    ...(list ? ['--list', '--reporter=json'] : [`--reporter=json,${reporter}`]),
  ], {
    ...env,
    R7_FAILURE_DIAGNOSTICS_FILE: join(directory, 'first-failure.jsonl'),
  }, signal, { launch, timeoutMs: phase === 'products' ? PRODUCT_PHASE_MS : undefined });
}

if (import.meta.main) {
  try {
    process.exitCode = await main(process.argv.slice(2).filter(arg => arg !== '--'));
  } catch (error) {
    console.error(redact(error instanceof Error ? error.message : String(error)));
    process.exitCode = error instanceof RunLockBusy ? 75 : 1;
  }
}
