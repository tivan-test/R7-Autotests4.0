import { randomUUID } from 'node:crypto';
import { constants, closeSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import type { TestInfo } from '@playwright/test';
import { ROOT } from './env';
import type { AttemptKey, PhasePair } from './phase-attempt-evidence';
import { browserProjectIds, setupProjectName } from './selection';
import { verifiedYandexExecutableKey } from './browsers';

const systemPath = '/usr/bin:/bin:/usr/sbin:/sbin';
const packages = ['@playwright/test', 'playwright', 'playwright-core', 'dotenv'] as const;
const digest = /^[0-9a-f]{64}$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const gitSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const nativeLaunchRefKey = 'R7_NATIVE_LAUNCH_REF';
export const nativeAnnotation = 'r7-native-source-v1';

type Envelope = { version: 1; nonce: string; launchRef: string; pid: number };
type NativeInput = PhasePair & { sourceSha256: string };
type NativeBuild = {
  platform: 'darwin';
  arch: 'arm64';
  bunVersion: string;
  playwrightVersion: string;
  commit: string;
  tree: string;
  imageSha256: string;
  projectManifestSha256: string;
  depsManifestSha256: string;
  bunSha256: string;
  lockSha256: string;
};
export type NativeExecution = NativeBuild & {
  version: 1;
  sealed: boolean;
  operationId: string;
  launchRef: string;
  inputs: NativeInput[];
};
export type NativeLaunch = Envelope & NativeBuild & {
  control: string;
  root: string;
  bun: string;
  cli: string;
  worker: string;
  browserCache: string;
  dataTargets: { auth: string; runs: string };
  settingsDirectory: string;
  packageRoots: Record<typeof packages[number], string>;
  scope: NativeInput[];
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

const resolveFrom = (importer: string, name: string) => realpathSync(createRequire(importer).resolve(name));

function validatePackages(launch: NativeLaunch): void {
  const { root, packageRoots } = launch;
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
      start.platform === process.platform && start.arch === process.arch && start.bunVersion === Bun.version &&
      start.bunVersion === '1.4.4' && start.playwrightVersion === '1.64.1' &&
      [start.commit, start.tree].every(value => typeof value === 'string' && gitSha.test(value)) &&
      start.commit.length === start.tree.length &&
      [start.imageSha256, start.projectManifestSha256, start.depsManifestSha256, start.bunSha256, start.lockSha256]
        .every(value => typeof value === 'string' && digest.test(value)),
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
    const pairs = new Set<string>();
    for (const entry of start.scope) {
      requireLaunch(entry && Object.keys(entry).length === 4 && /^(SM|RG)-\d{4}$/.test(entry.id) &&
        /^tests\/web-pc\/(setup|smoke|regress)\/[\w.-]+\.ts$/.test(entry.file) &&
        typeof entry.sourceSha256 === 'string' && digest.test(entry.sourceSha256) &&
        (entry.id === 'SM-0000' ? browserProjectIds.some(id => entry.project === setupProjectName(id))
          : browserProjectIds.some(id => entry.project === id)) &&
        !pairs.has(entry.id + ':' + entry.project), 'некорректная область проверенных тестов');
      pairs.add(entry.id + ':' + entry.project);
    }
    validatePackages(start);
    return { ...start, control, settingsDirectory };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Проверенный native-запуск:')) throw error;
    throw new Error('Проверенный native-запуск: недействительная стартовая квитанция host.');
  }
}

export function nativeInput(launch: Pick<NativeLaunch, 'scope'>, pair: PhasePair): NativeInput | undefined {
  const matches = launch.scope.filter(entry => entry.id === pair.id && entry.project === pair.project);
  if (matches.length === 1 && matches[0].file === 'tests/web-pc/' + pair.file && digest.test(matches[0].sourceSha256))
    return matches[0];
}

export function nativeExecution(launch: NativeLaunch, operationId: string, pairs: readonly PhasePair[],
  confirmation: NativeConfirmation | undefined): NativeExecution {
  const { launchRef, platform, arch, bunVersion, playwrightVersion, commit, tree, imageSha256,
    projectManifestSha256, depsManifestSha256, bunSha256, lockSha256 } = launch;
  const inputs = pairs.map(pair => {
    const input = nativeInput(launch, pair);
    requireLaunch(input, 'не найдены принятые байты сценария');
    const { id, file, project, sourceSha256 } = input;
    return { id, file, project, sourceSha256 };
  });
  return { version: 1, sealed: !!confirmation, operationId, launchRef, platform, arch, bunVersion, playwrightVersion,
    commit, tree, imageSha256, projectManifestSha256, depsManifestSha256, bunSha256, lockSha256, inputs };
}

export function validateNativeSelection(launch: NativeLaunch, pairs: readonly PhasePair[]): void {
  const testRoot = join(launch.root, 'tests/web-pc');
  for (const { id, file, project } of pairs) {
    const path = join(testRoot, file);
    requireLaunch(isWithin(testRoot, path) && canonicalFile(path) && nativeInput(launch, { id, file, project }),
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
    ['BASE_URL', 'CORP_LOGIN_HOST', 'R7_ATTEMPT_PHASE', 'R7_FAILURE_DIAGNOSTICS_FILE', verifiedYandexExecutableKey].includes(key)));
  return {
    ...env, CI: '1', FORCE_COLOR: '0', PATH: systemPath, R7_NO_DOTENV: '1',
    ...(env.R7_ATTEMPT_PHASE && { [nativeLaunchRefKey]: launch.launchRef }),
    HOME: directory('home'), TMPDIR: tmp, TMP: tmp, TEMP: tmp,
    PWTEST_CACHE_DIR: directory('pw-cache'), BUN_INSTALL_CACHE_DIR: directory('bun-cache'),
    BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', PLAYWRIGHT_BROWSERS_PATH: launch.browserCache,
  };
}

type WorkerContext = Pick<NativeLaunch, 'launchRef' | 'root' | 'control' | 'bun' | 'worker' | 'packageRoots'>;
const cacheKeys = { home: 'HOME', tmp: 'TMPDIR', 'pw-cache': 'PWTEST_CACHE_DIR', 'bun-cache': 'BUN_INSTALL_CACHE_DIR' } as const;

export function annotateNativeAttempt(info: TestInfo, key: AttemptKey, caseId: string): void {
  const launchRef = process.env[nativeLaunchRefKey];
  if (!launchRef || !uuid.test(launchRef)) return;
  try {
    const entry = (info as TestInfo & { _requireFile?: string })._requireFile;
    const worker = process.argv[1];
    if (!entry || !worker || !canonicalFile(entry) || !canonicalFile(info.file)) return;
    const testModule = resolveFrom(entry, '@playwright/test');
    const cache = Object.fromEntries(Object.entries(cacheKeys)
      .map(([name, env]) => [name, realpathSync(process.env[env] ?? '')]));
    info.annotations.push({ type: nativeAnnotation, description: JSON.stringify({
      key, caseId, launchRef, pid: process.pid, ppid: process.ppid, entry, declaration: info.file,
      cwd: process.cwd(), bun: realpathSync(process.execPath), worker: realpathSync(worker), flags: process.execArgv,
      packages: {
        '@playwright/test': testModule, playwright: resolveFrom(testModule, 'playwright/test'),
        'playwright-core': resolveFrom(worker, 'playwright-core'), dotenv: resolveFrom(join(ROOT, 'automation/runner/env.ts'), 'dotenv'),
      }, cache,
      transpilerDisabled: process.env.BUN_RUNTIME_TRANSPILER_CACHE_PATH === '0' && process.env.PATH === systemPath,
    }) });
  } catch { /* An unsupported worker never changes the test outcome. */ }
}

function exactKeys(input: unknown, fields: readonly string[]): input is Record<string, unknown> {
  return !!input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === fields.length && fields.every(field => Object.hasOwn(input, field));
}

export function readNativeAttempt(raw: string, key: AttemptKey, pair: PhasePair, launch: WorkerContext, cliPid: number):
  { workerPid: number; sourcePathMatches: boolean } | undefined {
  if (raw.length > 16_384 || !isPid(cliPid)) return;
  try {
    const claim: unknown = JSON.parse(raw);
    if (!exactKeys(claim, ['key', 'caseId', 'launchRef', 'pid', 'ppid', 'declaration', 'entry', 'cwd', 'bun', 'worker',
      'flags', 'packages', 'cache', 'transpilerDisabled']) || !exactKeys(claim.key, Object.keys(key)) ||
      Object.entries(key).some(([field, value]) => (claim.key as Record<string, unknown>)[field] !== value) ||
      claim.caseId !== pair.id || claim.launchRef !== launch.launchRef || claim.ppid !== cliPid ||
      !isPid(claim.pid) || claim.pid === cliPid || claim.cwd !== launch.root || claim.bun !== launch.bun ||
      claim.worker !== launch.worker || !Array.isArray(claim.flags) || !sameFlags(claim.flags, nativeBunFlags(launch.root)) ||
      !exactKeys(claim.packages, packages) || !exactKeys(claim.cache, Object.keys(cacheKeys)) ||
      claim.transpilerDisabled !== true || typeof claim.entry !== 'string' || typeof claim.declaration !== 'string') return;
    const resolutions = claim.packages;
    if (packages.some(name => {
      const file = resolutions[name], root = launch.packageRoots[name];
      return typeof file !== 'string' || !isWithin(root, file) || join(root, relative(root, file)) !== file;
    })) return;
    if (typeof claim.cache.home !== 'string') return;
    const scratch = dirname(claim.cache.home);
    const cache = claim.cache;
    if (dirname(scratch) !== launch.control || !relative(launch.control, scratch).startsWith('cli-') ||
      Object.keys(cacheKeys).some(name => cache[name] !== join(scratch, name))) return;
    const file = join(launch.root, 'tests/web-pc', pair.file);
    return { workerPid: claim.pid, sourcePathMatches: claim.entry === file && claim.declaration === file };
  } catch { /* Malformed or ambiguous claims confer no evidence. */ }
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
