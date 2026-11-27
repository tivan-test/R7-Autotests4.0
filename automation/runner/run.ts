import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { JSONReport } from '@playwright/test/reporter';
import { verifyProductFiles, webPcTests } from '../catalog/entries';
import { prepareAccounts, type AccountNumber } from './accounts';
import { baseUrl, loadRunnerEnv, redact, redactTestTitle, ROOT, RUN_RUNS, testEnv } from './env';
import { executePreparedPlan, preparationState } from './preparation';
import { RunJuxt } from './juxt-run';
import { publishSaved, savedRunDirectory } from './publish-run';
import { firstFailures } from './failure-reporter';
import { allSpecs, buildRunResult, parsePlaywrightReport, saveRunResult, writeAtomic } from './run-result';
import { browserNames, requiredAccountCount, selectProductIds, type CatalogItem, type SelectionOptions } from './selection';

type BrowserProject = typeof browserNames[number];
type ProductTest = CatalogItem & { projects: readonly string[]; file: string };
type RunOptions = SelectionOptions & { browsers: BrowserProject[] };
const setupId = 'SM-0000';
const testDirectory = 'tests/web-pc/';
const requiredSetup = webPcTests.find(test => test.id === setupId && test.role === 'setup');

async function playwright(args: string[], env: Record<string, string>, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const child = Bun.spawn([process.execPath, '--no-env-file', join(ROOT, 'node_modules/@playwright/test/cli.js'), 'test', ...args], {
    cwd: ROOT, env, stdout: 'pipe', stderr: 'pipe',
  });
  const stop = () => child.kill('SIGTERM');
  if (signal) signal.addEventListener('abort', stop, { once: true });
  else {
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }
  try {
    const [code, stdout, stderr] = await Promise.all([
      child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
    ]);
    return { code, stdout, stderr, signal: child.signalCode === null ? null : String(child.signalCode) };
  } finally {
    if (signal) signal.removeEventListener('abort', stop);
    else {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
    }
  }
}

export async function loadProductCatalog(): Promise<ProductTest[]> {
  verifyProductFiles(ROOT);
  const listed = await playwright(['--list', '--reporter=json'], testEnv([]));
  if (listed.code !== 0) throw new Error(listed.stderr.trim() || 'Playwright не смог получить каталог.');
  const report: JSONReport = JSON.parse(listed.stdout);
  const specs = allSpecs(report.suites);
  const setups = specs.filter(spec => spec.tests.some(test => test.projectName === 'setup'));
  if (setups.length !== 1 || !setups[0].title.startsWith(setupId + ' ') ||
      requiredSetup?.file !== testDirectory + setups[0].file || setups[0].tests.length !== 1 ||
      !setups[0].tags.includes('smoke') || setups[0].tags.includes('regress')) throw new Error('Ожидался один setup SM-0000 из манифеста.');
  requiredAccountCount({ id: setupId, title: setups[0].title, tags: setups[0].tags.map(tag => '@' + tag) });
  const byLocation = new Map<string, ProductTest>();
  for (const spec of specs.filter(spec => spec !== setups[0])) {
    const id = /^(SM|RG)-\d{4}(?= )/.exec(spec.title)?.[0];
    const tags = spec.tags.map(tag => '@' + tag);
    if (!id || id === setupId) throw new Error(`Некорректный продуктовый ID в «${spec.title}»: ${spec.file}.`);
    const key = JSON.stringify([spec.file, spec.line, spec.column, spec.title]);
    const previous = byLocation.get(key);
    const projects = [...(previous?.projects ?? []), ...spec.tests.map(test => test.projectName)];
    if (projects.length !== new Set(projects).size) throw new Error(`повтор ID ${id}`);
    byLocation.set(key, { id, title: spec.title, tags, file: spec.file, projects });
  }
  const catalog = [...byLocation.values()];
  verifyRequiredDiscovery(catalog);
  return catalog;
}

function verifyRequiredDiscovery(catalog: readonly ProductTest[]): void {
  const remaining = new Map(webPcTests.filter(spec => spec.role !== 'setup').map(spec => [spec.id, spec]));
  for (const test of catalog) {
    const spec = remaining.get(test.id);
    const kindTags = test.tags.filter(tag => tag === '@smoke' || tag === '@regress');
    if (!spec || spec.file !== testDirectory + test.file || kindTags.length !== 1 || kindTags[0] !== `@${spec.role}`) {
      throw new Error(`Каталог Playwright: незарегистрированная, повторная или несовпадающая проверка ${test.id} в ${test.file}.`);
    }
    const projects: readonly string[] = spec.role === 'regress' ? ['chromium'] : browserNames;
    const missing = projects.filter(project => !test.projects.includes(project));
    const extra = test.projects.filter(project => !projects.includes(project));
    if (missing.length || extra.length) throw new Error(`Каталог Playwright: ${test.id}, ${test.file}: отсутствуют проекты [${missing}], лишние [${extra}].`);
    remaining.delete(test.id);
  }
  if (remaining.size) throw new Error(`В каталоге Playwright отсутствуют обязательные тесты: ${[...remaining.keys()].join(', ')}.`);
}

export function makeRunPlan(catalog: readonly ProductTest[], options: RunOptions) {
  if (!requiredSetup) throw new Error('В манифесте нет setup SM-0000.');
  const expectedProductIds = selectProductIds(catalog, options);
  if (!expectedProductIds.length && options.browsers.some(browser => browser !== 'chromium')) throw Error('Отдельный SM-0000 выполняется в Chromium.');
  const additionalAccounts = new Set<AccountNumber>();
  const accountCounts = new Map<string,AccountNumber>();
  const expected = expectedProductIds.flatMap(id => {
    const item = catalog.find(entry => entry.id === id)!;
    const count = requiredAccountCount(item);
    accountCounts.set(id, count);
    if (count >= 2) additionalAccounts.add(2);
    if (count === 3) additionalAccounts.add(3);
    const projects = item.tags.includes('@regress') ? ['chromium'] : options.browsers;
    return projects.map(project => {
      if (!item.projects.includes(project)) throw new Error(`${id} отсутствует в проекте ${project}.`);
      return { id, project, file: item.file };
    });
  });
  return {
    setupId: setupId as typeof setupId,
    setupFile: requiredSetup.file.slice(testDirectory.length),
    expectedProductIds,
    expected,
    browsers: expected.length ? [...new Set(expected.map(pair => pair.project))] : ['chromium'],
    accountCounts,
    additionalAccounts: [...additionalAccounts].sort(),
  };
}

function optionsFromCli(args: string[]): RunOptions & { list?: boolean; local?: boolean; resume?: string } {
  const { values } = parseArgs({
    args,
    options: {
      only: { type: 'string' },
      ids: { type: 'string' },
      local: { type: 'boolean' },
      publish: { type: 'boolean' },
      'resume-publication': { type: 'string' },
      grep: { type: 'string', short: 'g' },
      browsers: { type: 'string', default: 'chromium' },
      list: { type: 'boolean' },
    },
  });
  const { only, grep, browsers, list, local, publish, ids } = values;
  const resume = values['resume-publication'];
  if (local && publish) throw Error('Выберите --publish или --local.');
  if (resume !== undefined && (args.length !== (args[0].includes('=') ? 1 : 2) || !resume)) {
    throw Error('--resume-publication используется отдельно и ожидает UUID прогона.');
  }
  if (only !== undefined && only !== 'smoke' && only !== 'regress') throw new Error('--only принимает smoke или regress.');
  if (grep !== undefined && !grep.trim()) throw new Error('Фильтр -g должен быть непустым.');
  const projects = browsers.split(',').map(name => name.trim() as BrowserProject);
  if (projects.some(name => !browserNames.includes(name))) throw new Error(`--browsers принимает ${browserNames.join(', ')}.`);
  return { only, ids: ids?.split(',').map(value => value.trim()), grep: grep === undefined ? undefined : new RegExp(grep), browsers: [...new Set(projects)], list, local, resume };
}

async function main(args: string[]): Promise<number> {
  const options = optionsFromCli(args);
  if (options.resume) {
    const dir = savedRunDirectory(options.resume);
    await publish(dir, new RunJuxt());
    return 0;
  }
  const plan = makeRunPlan(await loadProductCatalog(), options);
  const startedAt = new Date();
  const operationId = randomUUID();
  const runDir = join(RUN_RUNS, `${startedAt.toISOString().replace(/[:.]/g, '-')}_${operationId}`);
  console.log(`Проекты: ${plan.browsers.join(', ')}. Подготовка: ${plan.setupId}. Продуктовые тесты: ${plan.expectedProductIds.join(', ') || 'не выбраны'}.`);

  if (options.list) {
    const directory = mkdtempSync(join(tmpdir(), 'r7-list-'));
    try {
      const listed = await runSelectedPlaywright(plan, directory, testEnv([]), true);
      if (listed.stderr) process.stderr.write(redact(listed.stderr));
      process.stdout.write(redact(listed.stdout));
      return listed.code;
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  const publisher = options.local ? undefined : new RunJuxt();
  const preparation = preparationState();
  mkdirSync(runDir, { recursive: true, mode: 0o700 });
  const controller = new AbortController();
  const interrupt = () => controller.abort('SIGINT');
  const terminate = () => controller.abort('SIGTERM');
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', terminate);
  const diagnostics: string[] = [];
  let stand: string | null = null;
  let reply: Awaited<ReturnType<typeof runSelectedPlaywright>> | undefined;
  let report: JSONReport | undefined;
  let finished = false;
  async function runPhase(pairs: typeof plan.expected, env: Record<string,string>, phase: 'setup'|'products'|'combined') {
    const selected = { ...plan, expected:pairs, browsers:[...new Set(pairs.map(pair => pair.project))] };
    reply = await runSelectedPlaywright(selected, runDir, env, false, controller.signal, phase);
    if (reply.stderr.trim()) diagnostics.push(redact(reply.stderr.trim()));
    const partial = parsePlaywrightReport(reply.stdout);
    report = report ? mergePhaseReports(report, partial) : partial;
    return partial;
  }
  try {
    await executePreparedPlan(plan,{
      configure(role) {
        controller.signal.throwIfAborted();
        try { return loadRunnerEnv([role]); }
        finally {
          try { stand = redact(baseUrl()); } catch { /* Invalid configuration is recorded as a preparation failure. */ }
        }
      },
      async singleRole(pairs, env) { await runPhase(pairs, env, 'combined'); },
      async setup(env) {
        const setup = await runPhase([], env, 'setup');
        const entries = allSpecs(setup.suites).filter(spec => spec.file === plan.setupFile && spec.title.startsWith(setupId+' '))
          .flatMap(spec => spec.tests.filter(test => test.projectName === 'setup'));
        return !reply?.code && !reply?.signal && !setup.errors.length && entries.length === 1 &&
          entries[0].results.filter(attempt => attempt.workerIndex >= 0).at(-1)?.status === 'passed';
      },
      login: role => prepareAccounts([role],undefined,{freshLogin:true,signal:controller.signal,runDir}),
      async expiry() {
        const { prepareExpiration } = await import('./expiry');
        return prepareExpiration(controller.signal);
      },
      async products(pairs, env) {
        if (pairs.some(pair => pair.id === 'RG-0179') && process.env.R7_W19_EXPIRY_STATE) {
          env.R7_W19_EXPIRY_STATE = process.env.R7_W19_EXPIRY_STATE;
        }
        await runPhase(pairs,env,'products');
      },
    },preparation);
    finished = !!reply;
  } catch (error) {
    diagnostics.push(redact(error instanceof Error ? error.message : String(error)));
  }

  try {
    const signal = (controller.signal.reason as string | undefined) ?? reply?.signal ?? null;
    if (signal) diagnostics.push(`Прогон прерван сигналом ${signal}.`);
    const failures = firstFailures(join(runDir, 'first-failure.jsonl'));
    if (!report) for (const failure of failures) {
      diagnostics.push(`${failure.title} · ${failure.project} · попытка ${failure.retry + 1}. ${failure.step}: ${failure.message}`);
    }
    const { result, attachments } = await buildRunResult({
      plan, runDir, operationId, startedAt, stand, report, ...preparation, finished: finished && !signal,
      playwrightExitCode: reply?.code ?? null, signal, diagnostics, failures,
    });
    saveRunResult(runDir, result);
    if (report) writeAtomic(join(runDir, 'playwright.json'), redactPlaywrightReport(report, attachments) + '\n');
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
    if (publisher && !signal) {
      try {
        await publish(runDir, publisher);
      } catch (error) {
        console.error('Публикация Juxt не завершена:', redact(error instanceof Error ? error.message : String(error)));
        console.error(`Продолжить без запуска тестов: ./run-tests --resume-publication ${operationId}`);
        return result.exitCode || 1;
      }
    }
    return result.exitCode;
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', terminate);
  }
}

async function publish(dir: string, client: RunJuxt) {
  const { url, confirmed, newer } = await publishSaved(dir, client);
  console.log(`Отчёт в Juxt: ${url}. Проверено записей реестра: ${confirmed}.`);
  if (newer.length) console.log(`В реестре сохранены более свежие результаты: ${newer.join(', ')}.`);
}

export function redactPlaywrightReport(report: JSONReport, artifacts = new Map<string, string>()): string {
  const sourcePaths = [...new Set([ROOT, realpathSync(ROOT)])];
  const scrub = (input: string) => redact(sourcePaths.reduce((value, path) => value.replaceAll(path + '/', ''), input));
  return JSON.stringify(report, function (key, value) {
    if (typeof value !== 'string') return value;
    // Preserve Playwright's known identifiers and outcomes when a short credential overlaps them.
    if (key === 'title') return redactTestTitle(value);
    if (['projectId', 'projectName'].includes(key) && (value === 'setup' || browserNames.some(name => name === value))) return value;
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
  plan: ReturnType<typeof makeRunPlan>, directory: string, env: Record<string, string>, list = false, signal?: AbortSignal, phase?: 'setup'|'products'|'combined',
) {
  const testList = join(directory, phase === 'setup' ? 'playwright-setup.txt' : 'playwright-tests.txt');
  const setupOnly = !plan.expected.length;
  writeFileSync(testList, setupOnly ? `[setup] › ${plan.setupFile}\n` :
    plan.expected.map(({ project, file }) => `[${project}] › ${file}`).join('\n') + '\n');
  const reporter = join(ROOT, 'automation/runner/failure-reporter.ts');
  return playwright([
    ...(setupOnly ? ['setup'] : plan.browsers).map(project => `--project=${project}`),
    `--test-list=${testList}`,
    `--output=${join(directory, 'artifacts', phase ?? '')}`,
    ...(phase === 'products' ? ['--no-deps'] : []),
    '--workers=1', '--retries=1',
    ...(list ? ['--list', '--reporter=list'] : [`--reporter=json,${reporter}`]),
  ], {
    ...env,
    R7_FAILURE_DIAGNOSTICS_FILE: join(directory, 'first-failure.jsonl'),
  }, signal);
}

if (import.meta.main) {
  try {
    process.exitCode = await main(process.argv.slice(2).filter(arg => arg !== '--'));
  } catch (error) {
    console.error(redact(error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  }
}
