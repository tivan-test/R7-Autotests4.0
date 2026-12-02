import { execFile, execFileSync, type ChildProcess } from 'node:child_process';
import { accessSync, constants, realpathSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { chromium, firefox, webkit, type BrowserServer } from '@playwright/test';
import { promisify } from 'node:util';
import { browserProfile, type BrowserId, type BrowserProfile, type YandexCompatibility } from './browsers';
import {
  attemptBrowserIdentity, browserRuntime, matchesAttemptBrowserIdentity,
  type AttemptProcessRole, type BrowserAvailability, type BrowserEvidence, type BrowserRuntime, type VerifiedAttemptProcess,
} from './browser-evidence';
import { testEnv } from './env';
import { confirmBrowserProcessImage, rosettaImageLabel } from './browser-process-image';

const engines = { chromium, firefox, webkit };
const launchTimeout = 30_000;
const connectionTimeout = 5_000;
type Engine = BrowserProfile['engine'];
type LaunchOptions = NonNullable<Parameters<typeof chromium.launchServer>[0]>;
type ProbeSession = {
  process(): Pick<ChildProcess, 'pid' | 'spawnfile' | 'exitCode' | 'signalCode'>;
  version(): Promise<string>;
  close(): Promise<void>;
};
export type ProbeOptions = {
  env?: Readonly<Record<string, string | undefined>>;
  runtime?: BrowserRuntime;
  launch?: (engine: Engine, options: LaunchOptions, signal?: AbortSignal) => Promise<ProbeSession>;
  signal?: AbortSignal;
  onYandexExecutable?: (executable: string) => void;
};

class ProbeProblem extends Error {}

const versionPattern = /^\d+(?:\.\d+){0,5}(?:[a-zA-Z]\d*)?$/;

function normalizedVersion(version: string): string {
  if (!versionPattern.test(version)) {
    throw new ProbeProblem('Запущенный процесс не подтвердил версию браузера.');
  }
  return version;
}

export function isYandexBrowserEvidence(actual: BrowserEvidence): boolean {
  return actual.id === 'yandex' && actual.engine === 'chromium' && actual.product === 'Yandex Browser' &&
    actual.channel === undefined && actual.process?.executable === (actual.os === 'darwin' ? 'Yandex' : 'yandex_browser') &&
    Number.isSafeInteger(actual.process.pid) && actual.process.pid > 0 &&
    versionPattern.test(actual.browserVersion) && versionPattern.test(actual.engineVersion);
}

const compatibilityKeys = ['os', 'osVersion', 'arch', 'browserVersion', 'playwrightVersion'] as const;
export type YandexCompatibilityTuple = Pick<YandexCompatibility, typeof compatibilityKeys[number]>;
const knownValue = (value: unknown) =>
  typeof value === 'string' && value.trim() === value && value.length > 0 &&
  !/^(?:unknown|unspecified|unverified|n\/?a|none|null|undefined|неизвестно|не определ[её]н[ао]?|[-?]+)$/i.test(value);

function isYandexCompatibilityRecord(value: unknown): value is YandexCompatibility {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Partial<Record<keyof YandexCompatibility, unknown>>;
  const { status, evidence } = record;
  return (status === 'compatible' || status === 'incompatible' || status === 'blocked') &&
    compatibilityKeys.every(key => knownValue(record[key])) &&
    Array.isArray(evidence) && evidence.length > 0 && evidence.every(knownValue);
}

export function parseYandexCompatibility(value: unknown): readonly YandexCompatibility[] {
  const records: readonly unknown[] = Array.isArray(value) ? value : [];
  return records.filter(isYandexCompatibilityRecord);
}

export function checkYandexCompatibility(actual: BrowserEvidence, records: readonly YandexCompatibility[]): boolean {
  return isYandexBrowserEvidence(actual) && !!compatibleYandexTuple(actual, records);
}

export function compatibleYandexTuple(actual: YandexCompatibilityTuple, records: readonly YandexCompatibility[]): YandexCompatibilityTuple | undefined {
  const record = records.find(entry => isYandexCompatibilityRecord(entry) && entry.status === 'compatible' && sameYandexTuple(actual, entry));
  if (!record) return;
  const { os, osVersion, arch, browserVersion, playwrightVersion } = record;
  return { os, osVersion, arch, browserVersion, playwrightVersion };
}

export function sameYandexTuple(actual: YandexCompatibilityTuple, accepted: YandexCompatibilityTuple): boolean {
  return compatibilityKeys.every(key => actual[key] === accepted[key]);
}

function plist(path: string, field: string): string {
  return execFileSync('/usr/bin/plutil', ['-extract', field, 'raw', '-o', '-', path],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2_000 }).trim();
}

function linuxPackage(executable: string, expected: string): string {
  const query = (args: string[]) => execFileSync('/usr/bin/dpkg-query', args,
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2_000 }).trim();
  if (!query(['-S', executable]).split('\n').some(line => line === expected + ': ' + executable)) {
    throw new ProbeProblem('Исполняемый файл не принадлежит ожидаемому пакету браузера.');
  }
  return normalizedVersion(query(['-W', '--showformat=${Version}', expected]).split('-')[0]);
}

type Identity = Pick<BrowserEvidence, 'product' | 'browserVersion' | 'build'> & { executable: string };

const brands = {
  chrome: { product: 'Google Chrome', linux: '/opt/google/chrome/chrome', package: 'google-chrome-stable',
    mac: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', bundleId: 'com.google.Chrome' },
  edge: { product: 'Microsoft Edge', linux: '/opt/microsoft/msedge/msedge', package: 'microsoft-edge-stable',
    mac: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', bundleId: 'com.microsoft.edgemac' },
  yandex: { product: 'Yandex Browser', linux: '/opt/yandex/browser/yandex_browser', package: 'yandex-browser-stable',
    mac: '/Applications/Yandex.app/Contents/MacOS/Yandex', bundleId: 'ru.yandex.desktop.yandex-browser' },
} as const;

// Observed on the official Apple Silicon distribution linked by browser.yandex.ru.
// A plist alone cannot establish that an arbitrary application was signed by Yandex.
const yandexSignature = 'anchor apple generic and identifier "ru.yandex.desktop.yandex-browser" and certificate leaf[subject.OU] = "477EAT77S3"';
const signatureArgs = (executable: string) => ['--verify', '--strict', '-R', '=' + yandexSignature, executable];

function brandedIdentity(id: keyof typeof brands, executable: string): Identity {
  const brand = brands[id];
  const wrongBrand = () => new ProbeProblem('Исполняемый файл не подтвердил принадлежность выбранному браузеру.');
  if (process.platform === 'darwin') {
    const macBrand = brands[id];
    if (executable !== macBrand.mac) throw wrongBrand();
    if (id === 'yandex') execFileSync('/usr/bin/codesign', signatureArgs(executable), {
      timeout: 5_000, stdio: 'ignore', env: { PATH: '/usr/bin:/bin' },
    });
    const contents = dirname(dirname(executable));
    const info = join(contents, 'Info.plist');
    if (plist(info, 'CFBundleIdentifier') !== macBrand.bundleId ||
        plist(info, 'CFBundleExecutable') !== basename(executable)) throw wrongBrand();
    return { product: brand.product, browserVersion: normalizedVersion(plist(info, 'CFBundleShortVersionString')),
      executable: basename(executable) };
  }
  if (process.platform === 'linux') {
    if (executable !== brand.linux) throw wrongBrand();
    return { product: brand.product, browserVersion: linuxPackage(executable, brand.package), executable: basename(executable) };
  }
  throw new ProbeProblem('Проверка подлинности этого браузера в данной ОС не реализована.');
}

function browserInstall(executable: string, prefix: string): { root: string; revision: string } | undefined {
  for (let directory = dirname(executable); dirname(directory) !== directory; directory = dirname(directory)) {
    const name = basename(directory);
    if (name.startsWith(prefix) && /^\d+$/.test(name.slice(prefix.length))) {
      return { root: dirname(directory), revision: name.slice(prefix.length) };
    }
  }
}

function processIdentity(profile: BrowserProfile, executable: string, version: string): Identity {
  const id = profile.id;
  if (id === 'chrome' || id === 'edge' || id === 'yandex') return brandedIdentity(id, executable);

  const registered = engines[profile.engine].executablePath();
  const installation = browserInstall(registered, id + '-');
  const prefix = id === 'chromium' ? 'chromium_headless_shell-' : id + '-';
  const actual = browserInstall(executable, prefix);
  if (!installation || !actual || realpathSync(installation.root) !== actual.root || installation.revision !== actual.revision ||
      (id === 'chromium' ? !/^chrome-headless-shell(?:\.exe)?$/.test(basename(executable)) : realpathSync(registered) !== executable)) {
    throw new ProbeProblem('Исполняемый файл не соответствует установленной сборке Playwright.');
  }
  const product = { chromium: 'Playwright Chromium Headless Shell', firefox: 'Playwright Firefox', webkit: 'Playwright WebKit' }[id];
  return { product, browserVersion: version, build: prefix + actual.revision,
    executable: relative(join(actual.root, prefix + actual.revision), executable) };
}

export type TranslatedAttemptProcess = {
  osImage: typeof rosettaImageLabel;
  launchPid: number;
  engineVersion: string;
};

const inspectBrand = promisify(execFile);
const brandInspectionOptions = { timeout: 650, maxBuffer: 4_096, killSignal: 'SIGKILL' as const,
  env: { LC_ALL: 'C', PATH: '/usr/bin:/bin' } };

async function inspectActualBrand(id: keyof typeof brands, executable: string) {
  const brand = brands[id];
  let version: string;
  if (process.platform === 'darwin') {
    if (executable !== brand.mac) return;
    if (id === 'yandex') await inspectBrand('/usr/bin/codesign', signatureArgs(executable),
      { ...brandInspectionOptions, timeout: 5_000 });
    const packageInfo = join(dirname(dirname(executable)), 'Info.plist');
    const fields = await Promise.all(['CFBundleIdentifier', 'CFBundleExecutable', 'CFBundleShortVersionString'].map(field =>
      inspectBrand('/usr/bin/plutil', ['-extract', field, 'raw', '-o', '-', packageInfo], brandInspectionOptions)));
    if (fields[0].stdout.trim() !== brands[id].bundleId || fields[1].stdout.trim() !== basename(executable)) return;
    version = fields[2].stdout.trim();
  } else if (process.platform === 'linux') {
    const [ownership, installed] = await Promise.all([
      inspectBrand('/usr/bin/dpkg-query', ['-S', executable], brandInspectionOptions),
      inspectBrand('/usr/bin/dpkg-query', ['-W', '--showformat=${Version}', brand.package], brandInspectionOptions),
    ]);
    if (!ownership.stdout.split('\n').includes(`${brand.package}: ${executable}`)) return;
    version = installed.stdout.trim().split('-')[0];
  } else return;
  return { product: brand.product, browserVersion: normalizedVersion(version) };
}

export async function resolveManagedAttemptImage(registered: string, id: 'chromium' | 'firefox' | 'webkit',
  expected: NonNullable<ReturnType<typeof attemptBrowserIdentity>>,
): Promise<{ image: string; launcher?: string } | undefined> {
  if (!isAbsolute(registered) || !expected.build) return;
  // Read the expected cache and revision from the registry path before following any links.
  const installation = browserInstall(registered, id + '-');
  if (!installation || `${id}-${installation.revision}` !== (id === 'chromium' ? 'chromium-1248' : expected.build)) return;
  try {
    const cache = await realpath(installation.root);
    const build = join(cache, expected.build);
    const image = join(build, expected.image);
    if (await realpath(build) !== build || await realpath(image) !== image) return;
    if (id === 'webkit') {
      const launcher = join(build, 'pw_run.sh');
      if (await realpath(registered) !== launcher) return;
      return { image, launcher };
    }
    if (!expected.build.startsWith('chromium_headless_shell-') && await realpath(registered) !== image) return;
    return { image };
  } catch { return undefined; }
}

async function attemptImage(profile: BrowserProfile, expected: NonNullable<ReturnType<typeof attemptBrowserIdentity>>) {
  const { id } = profile;
  if (id === 'chrome' || id === 'edge' || id === 'yandex') {
    const image = process.platform === 'linux' ? brands[id].linux : process.platform === 'darwin' ? brands[id].mac : undefined;
    if (!image || await realpath(image) !== image || (id === 'yandex' && profile.executablePath !== image)) return;
    return { image };
  }
  return resolveManagedAttemptImage(engines[profile.engine].executablePath(), id, expected);
}

export async function observeAttemptBrowser(
  profile: BrowserProfile, role: AttemptProcessRole, version: string,
  launch: Pick<ChildProcess, 'pid' | 'spawnfile' | 'exitCode' | 'signalCode'>,
): Promise<VerifiedAttemptProcess | TranslatedAttemptProcess | undefined> {
  const launchPid = launch.pid;
  const active = () => launch.pid === launchPid && launch.exitCode === null && launch.signalCode === null;
  if (!launchPid || !active()) return;
  const engineVersion = normalizedVersion(version);
  const { id } = profile;
  const identity = attemptBrowserIdentity(id, role, process.platform, process.arch);
  const expected = identity && await attemptImage(profile, identity);
  if (!identity || !expected || !isAbsolute(launch.spawnfile) || await realpath(launch.spawnfile) !== (expected.launcher ?? expected.image)) return;
  let brand: Awaited<ReturnType<typeof inspectActualBrand>>;
  const live = await confirmBrowserProcessImage(launchPid, [expected.image], Boolean(expected.launcher), undefined,
    id === 'chrome' || id === 'edge' || id === 'yandex' ? async process => { brand = await inspectActualBrand(id, process.image); } : undefined);
  if (!live || !active()) return;
  if ('emulator' in live) return { osImage: live.emulator, launchPid, engineVersion };
  if ((identity.versionSource === 'bundle' || identity.versionSource === 'package') && !brand) return;
  const observed = {
    ...identity, actualBrowser: id, launchPid, browserPid: live.process.pid,
    browserVersion: brand?.browserVersion ?? engineVersion, engineVersion,
  };
  if (matchesAttemptBrowserIdentity(observed, id, role, process.platform, process.arch)) return observed;
}

async function stopServer(server: BrowserServer): Promise<boolean> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      server.close(),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Close timeout')), 4_000); }),
    ]);
    return true;
  } catch {
    await server.kill();
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function launchProbe(profile: BrowserProfile, options: LaunchOptions, signal?: AbortSignal): Promise<ProbeSession> {
  const type = engines[profile.engine];
  const server = await type.launchServer(options);
  let stopping: Promise<boolean> | undefined;
  function close() {
    return stopping ??= stopServer(server);
  }
  const abort = () => { void close().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  return {
    process: () => server.process(),
    async version() {
      const browser = await type.connect(server.wsEndpoint(), { timeout: connectionTimeout });
      return browser.version();
    },
    async close() {
      signal?.removeEventListener('abort', abort);
      const closedNormally = await close();
      if (!closedNormally && profile.id === 'yandex') {
        throw new ProbeProblem('Штатное закрытие Яндекс Браузера не подтверждено. Процесс остановлен принудительно.');
      }
    },
  };
}

export async function probeBrowser(id: BrowserId, options: ProbeOptions = {}): Promise<BrowserAvailability> {
  const { env = process.env, launch, signal } = options;
  const profile = browserProfile(id, env);
  let identity: Identity | undefined;
  let executablePath: string | undefined;
  let stage = 'запуск';
  try {
    signal?.throwIfAborted();
    if (profile.id === 'yandex') {
      stage = 'проверка исполняемого файла';
      const supplied = env.R7_YANDEX_EXECUTABLE;
      if (!supplied || !isAbsolute(supplied)) throw new ProbeProblem('Задайте абсолютный путь R7_YANDEX_EXECUTABLE.');
      executablePath = realpathSync(supplied);
      accessSync(executablePath, constants.X_OK);
      identity = brandedIdentity('yandex', executablePath);
      stage = 'запуск';
    }
    const childEnv = testEnv([]);
    delete childEnv.BASE_URL;
    delete childEnv.CORP_LOGIN_HOST;
    const launchOptions: LaunchOptions = {
      host: '127.0.0.1', timeout: launchTimeout, headless: true,
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
      ...(profile.channel && { channel: profile.channel }),
      ...(executablePath && { executablePath }),
      env: childEnv,
    };
    const session = await (launch ? launch(profile.engine, launchOptions, signal) : launchProbe(profile, launchOptions, signal));
    let evidence: BrowserEvidence;
    try {
      stage = 'подтверждение процесса';
      signal?.throwIfAborted();
      const spawned = session.process();
      if (!spawned.pid || spawned.exitCode !== null || spawned.signalCode !== null || !isAbsolute(spawned.spawnfile)) {
        throw new ProbeProblem('Playwright не подтвердил живой процесс браузера.');
      }
      process.kill(spawned.pid, 0);
      const actual = realpathSync(spawned.spawnfile);
      if (identity && actual !== executablePath) throw new ProbeProblem('Запущен другой исполняемый файл.');
      const engineVersion = normalizedVersion(await session.version());
      signal?.throwIfAborted();
      if (spawned.exitCode !== null || spawned.signalCode !== null) throw new ProbeProblem('Процесс браузера завершился во время проверки.');
      const { executable, ...details } = identity ?? processIdentity(profile, actual, engineVersion);
      evidence = {
        ...(options.runtime ?? browserRuntime(env)), id, engine: profile.engine, ...(profile.channel && { channel: profile.channel }),
        ...details, engineVersion, process: { pid: spawned.pid, executable },
      };
      stage = 'закрытие процесса';
    } finally {
      await session.close();
    }
    signal?.throwIfAborted();
    if (executablePath) options.onYandexExecutable?.(executablePath);
    return { id, status: 'available', evidence };
  } catch (error) {
    signal?.throwIfAborted();
    const missingBinary = error instanceof Error && /(?:Executable doesn't exist|distribution '.*' is not found|browser was not found)/i.test(error.message);
    const reason = error instanceof ProbeProblem ? error.message : missingBinary
      ? 'Исполняемый файл браузера отсутствует. Проверьте установку выбранного профиля.'
      : 'Не удалось проверить браузер. Этап — ' + stage + '.';
    return { id, status: 'blocked', reason };
  }
}

export async function probeBrowsers(ids: readonly BrowserId[], options?: ProbeOptions): Promise<BrowserAvailability[]> {
  const results: BrowserAvailability[] = [];
  const runtime = options?.runtime ?? browserRuntime(options?.env);
  for (const id of ids) results.push(await probeBrowser(id, { ...options, runtime }));
  return results;
}
