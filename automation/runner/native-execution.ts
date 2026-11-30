import { randomUUID } from 'node:crypto';
import { constants, closeSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import type { JSONReportTestResult } from '@playwright/test/reporter';
import { ROOT } from './env';
import type { PhasePair } from './phase-attempt-evidence';
import { browserProjectIds, setupProjectName } from './selection';

const systemPath = '/usr/bin:/bin:/usr/sbin:/sbin';
const packages = ['@playwright/test', 'playwright', 'playwright-core', 'dotenv'] as const;
const digest = /^[0-9a-f]{64}$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const gitSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
export const nativeAnnotation = 'r7-native-source-v1';

type Envelope = { version: 1; nonce: string; launchRef: string; pid: number };
export type NativeLaunch = Envelope & {
  control: string;
  root: string;
  bun: string;
  cli: string;
  worker: string;
  browserCache: string;
  commit: string;
  projectManifestSha256: string;
  imageSha256: string;
  dataTargets: { auth: string; runs: string };
  settingsDirectory: string;
  packageRoots: Record<typeof packages[number], string>;
  scope: PhasePair[];
};
export type NativePhaseProcesses = { phase: string; cliPid: number; workerPids: number[] };
type ConfirmedWorker = { phase: string; cliPid: number; workerPid: number };
export type NativeConfirmation = Envelope & { operationId: string; imageSha256: string; workers: ConfirmedWorker[] };

function requireLaunch(value: unknown, reason: string): asserts value {
  if (!value) throw new Error(`Проверенный native-запуск: ${reason}.`);
}

function isPid(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function readRecord(path: string): unknown {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    requireLaunch(stat.isFile() && stat.size <= 1024 * 1024, 'некорректная запись host');
    return JSON.parse(readFileSync(fd, 'utf8'));
  } finally { closeSync(fd); }
}

function isWithin(directory: string, file: string): boolean {
  const child = relative(directory, file);
  return !!child && !isAbsolute(child) && child !== '..' && !child.startsWith('..' + sep);
}

function canonicalFile(file: string): boolean {
  return lstatSync(file).isFile() && realpathSync(file) === file;
}

function canonicalDirectory(path: string): boolean {
  return lstatSync(path).isDirectory() && realpathSync(path) === path;
}

export function nativeBunFlags(root: string): string[] {
  return ['--no-install', '--no-env-file', '--config=' + join(root, 'automation/native/bunfig.toml')];
}

function sameFlags(actual: readonly string[], expected: readonly string[]): boolean {
  return actual.length === expected.length && actual.every((flag, i) => flag === expected[i]);
}

function validatePackages(launch: NativeLaunch): void {
  const { root, packageRoots } = launch;
  const resolveFrom = (importer: string, name: string) => realpathSync(createRequire(importer).resolve(name));
  for (const name of packages) {
    const path = packageRoots[name];
    requireLaunch(isWithin(join(root, 'node_modules'), path) && canonicalDirectory(path), 'неверный корень пакета');
  }
  const check = (importer: string, name: string, owner: keyof typeof packageRoots) => {
    requireLaunch(isWithin(packageRoots[owner], resolveFrom(importer, name)), `неверная резолюция ${name}`);
  };
  const config = join(root, 'playwright.config.ts');
  check(config, '@playwright/test', '@playwright/test');
  check(launch.cli, 'playwright/lib/program', 'playwright');
  check(resolveFrom(config, '@playwright/test'), 'playwright/test', 'playwright');
  check(launch.worker, 'playwright-core', 'playwright-core');
  check(join(root, 'automation/runner/env.ts'), 'dotenv', 'dotenv');

  const { webkit } = createRequire(config)('playwright') as typeof import('playwright');
  const shell = webkit.executablePath();
  const bundle = join(dirname(shell), 'Playwright.app/Contents/MacOS/Playwright');
  requireLaunch(canonicalDirectory(launch.browserCache) &&
    /^webkit-\d+\/pw_run\.sh$/.test(relative(launch.browserCache, shell)) &&
    canonicalFile(shell) && canonicalFile(bundle) && (lstatSync(shell).mode & 0o111) &&
    (lstatSync(bundle).mode & 0o111), 'отсутствует установленный WebKit');
}

export function readNativeLaunch(): NativeLaunch | undefined {
  const control = process.env.R7_NATIVE_CONTROL;
  const nonce = process.env.R7_NATIVE_NONCE;
  if (control === undefined && nonce === undefined) return;
  try {
    requireLaunch(process.platform === 'darwin' && process.arch === 'arm64' &&
      process.env.R7_RUNNER_RUNTIME === 'native' && control && nonce && digest.test(nonce) &&
      isAbsolute(control) && canonicalDirectory(control) && (lstatSync(control).mode & 0o777) === 0o700,
    'недействительный каталог управления');
    const start = readRecord(join(control, 'start.json')) as NativeLaunch;
    const { bun, cli, worker, dataTargets: targets, packageRoots } = start;
    requireLaunch(start.version === 1 && start.nonce === nonce && uuid.test(start.launchRef) &&
      start.pid === process.pid && start.root === ROOT && canonicalDirectory(ROOT) && process.cwd() === ROOT &&
      process.argv[1] === join(ROOT, 'automation/runner/run.ts') && canonicalFile(process.argv[1]) &&
      bun === join(ROOT, 'runtime/bin/bun') && canonicalFile(bun) && realpathSync(process.execPath) === bun &&
      sameFlags(process.execArgv, nativeBunFlags(ROOT)) && process.env.PATH === systemPath &&
      process.env.BUN_RUNTIME_TRANSPILER_CACHE_PATH === '0' &&
      start.browserCache === process.env.PLAYWRIGHT_BROWSERS_PATH &&
      gitSha.test(start.commit) && digest.test(start.projectManifestSha256) && digest.test(start.imageSha256),
    'стартовая квитанция не совпадает с процессом');
    for (const [key, name] of Object.entries({
      HOME: 'home', TMPDIR: 'tmp', PWTEST_CACHE_DIR: 'pw-cache', BUN_INSTALL_CACHE_DIR: 'bun-cache',
    })) {
      const expected = join(control, name);
      requireLaunch(process.env[key] === expected && canonicalDirectory(expected), 'неверный каталог запуска');
    }
    requireLaunch(process.env.TMP === process.env.TMPDIR && process.env.TEMP === process.env.TMPDIR,
      'неверный временный каталог запуска');
    requireLaunch(cli === join(packageRoots['@playwright/test'], 'cli.js') && canonicalFile(cli) &&
      worker === join(packageRoots.playwright, 'lib/worker/workerProcessEntry.js') && canonicalFile(worker) &&
      canonicalFile(join(ROOT, 'playwright.config.ts')) &&
      canonicalFile(join(ROOT, 'automation/runner/failure-reporter.ts')), 'неверный вход Playwright');

    const settingsDirectory = dirname(targets.auth);
    const privateDir = join(ROOT, 'private');
    requireLaunch(canonicalDirectory(settingsDirectory) && canonicalDirectory(privateDir),
      'неверный каталог настроек');
    for (const name of ['auth', 'runs'] as const) {
      const target = targets[name];
      requireLaunch(target === join(settingsDirectory, name) && isAbsolute(target) &&
        canonicalDirectory(target) && readlinkSync(join(privateDir, name)) === target &&
        !isWithin(target, control) && !isWithin(target, ROOT), 'неверная ссылка на данные');
    }
    requireLaunch(Array.isArray(start.scope), 'отсутствует область проверенных тестов');
    validatePackages(start);
    return { ...start, control, settingsDirectory };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Проверенный native-запуск:')) throw error;
    throw new Error('Проверенный native-запуск: недействительная стартовая квитанция host.');
  }
}

export function validateNativeSelection(launch: NativeLaunch, pairs: readonly PhasePair[]): void {
  const testRoot = join(launch.root, 'tests/web-pc');
  for (const { id, file, project } of pairs) {
    const path = join(testRoot, file);
    requireLaunch(isWithin(testRoot, path) && canonicalFile(path) && launch.scope.some(pair =>
      pair.id === id && pair.project === project && pair.file === 'tests/web-pc/' + file),
    `нет допуска для ${id} · ${project}`);
    const testModule = realpathSync(createRequire(path).resolve('@playwright/test'));
    requireLaunch(isWithin(launch.packageRoots['@playwright/test'], testModule), 'неверная резолюция теста');
  }
}

export function nativePlaywrightEnv(launch: NativeLaunch, selected: Record<string, string>): Record<string, string> {
  const root = mkdtempSync(join(launch.control, 'cli-'));
  const directory = (name: string) => {
    const path = join(root, name);
    mkdirSync(path, { mode: 0o700 });
    return path;
  };
  const tmp = directory('tmp');
  const env = Object.fromEntries(Object.entries(selected).filter(([key]) =>
    /^R7_USER[123]_(?:LOGIN|PASSWORD|FULL_NAME)$/.test(key) ||
    ['BASE_URL', 'CORP_LOGIN_HOST', 'R7_ATTEMPT_PHASE', 'R7_FAILURE_DIAGNOSTICS_FILE'].includes(key)));
  return {
    ...env, CI: '1', FORCE_COLOR: '0', PATH: systemPath, R7_NO_DOTENV: '1',
    HOME: directory('home'), TMPDIR: tmp, TMP: tmp, TEMP: tmp,
    PWTEST_CACHE_DIR: directory('pw-cache'), BUN_INSTALL_CACHE_DIR: directory('bun-cache'),
    BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', PLAYWRIGHT_BROWSERS_PATH: launch.browserCache,
  };
}

export function takeNativeWorkerPid(attempt: Pick<JSONReportTestResult, 'annotations' | 'workerIndex'>,
  cliPid: number): number | undefined {
  const claims = attempt.annotations.filter(annotation => annotation.type === nativeAnnotation);
  attempt.annotations = attempt.annotations.filter(annotation => annotation.type !== nativeAnnotation);
  if (attempt.workerIndex < 0 || claims.length !== 1 || typeof claims[0].description !== 'string' ||
      claims[0].description.length > 256) return;
  try {
    const claim = JSON.parse(claims[0].description);
    if (claim.ppid === cliPid && isPid(claim.pid) && claim.pid !== cliPid) return claim.pid;
  } catch { /* Missing or ambiguous workers have no host confirmation. */ }
}

function validPhase(phase: string): boolean {
  return /^products-\d{4,}$/.test(phase) || browserProjectIds.some(id => setupProjectName(id) === phase);
}

export async function finishNativeLaunch(launch: Envelope & Pick<NativeLaunch, 'control' | 'imageSha256'>, operationId: string,
  phases: readonly NativePhaseProcesses[], signal?: AbortSignal): Promise<NativeConfirmation | undefined> {
  if (signal?.aborted || !phases.length || !uuid.test(operationId) ||
      phases.some(phase => !validPhase(phase.phase) || !isPid(phase.cliPid))) return;
  const { control, nonce, launchRef, pid, imageSha256 } = launch;
  const request = { version: 1 as const, nonce, launchRef, pid, operationId, phases };
  const path = join(control, 'request.json');
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, JSON.stringify(request), { flag: 'wx', mode: 0o600 });
    linkSync(temp, path); // Publish exactly once, even if a stale request exists.
    const until = performance.now() + 8_000;
    while (!signal?.aborted && performance.now() < until) {
      let confirmation: NativeConfirmation;
      try { confirmation = readRecord(join(control, 'confirmation.json')) as NativeConfirmation; }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return;
        await Bun.sleep(25);
        continue;
      }
      if (!confirmation || confirmation.version !== 1 || confirmation.nonce !== nonce ||
          confirmation.launchRef !== launchRef || confirmation.pid !== pid ||
          confirmation.operationId !== operationId || confirmation.imageSha256 !== imageSha256 ||
          !Array.isArray(confirmation.workers)) return;
      const workers = new Set<number>();
      if (!confirmation.workers.every(worker => {
        if (!worker || workers.has(worker.workerPid) || !phases.some(phase => phase.phase === worker.phase &&
            phase.cliPid === worker.cliPid && phase.workerPids.includes(worker.workerPid))) return false;
        workers.add(worker.workerPid);
        return true;
      })) return;
      return confirmation;
    }
  } catch { /* Preserve the ordinary test result with unknown evidence. */ }
  finally {
    try { rmSync(temp, { force: true }); } catch { /* The host owns the control directory. */ }
  }
}
