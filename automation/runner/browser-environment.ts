import { execFileSync, type ChildProcess } from 'node:child_process';
import { accessSync, constants, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { chromium, firefox, webkit, type BrowserServer } from '@playwright/test';
import { browserProfile, type BrowserId, type BrowserProfile, type YandexCompatibility } from './browsers';
import { browserRuntime, type BrowserAvailability, type BrowserEvidence, type BrowserRuntime } from './browser-evidence';
import { testEnv } from './env';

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
    actual.channel === undefined && actual.process?.executable === 'yandex_browser' &&
    Number.isSafeInteger(actual.process.pid) && actual.process.pid > 0 &&
    versionPattern.test(actual.browserVersion) && versionPattern.test(actual.engineVersion);
}

const compatibilityKeys = ['os', 'osVersion', 'arch', 'browserVersion', 'playwrightVersion'] as const;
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
  return isYandexBrowserEvidence(actual) && records.some(record =>
    isYandexCompatibilityRecord(record) && record.status === 'compatible' &&
    compatibilityKeys.every(key => actual[key] === record[key]));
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

function brandedIdentity(id: 'chrome' | 'edge' | 'yandex', executable: string): Identity {
  const brands = {
    chrome: { product: 'Google Chrome', linux: '/opt/google/chrome/chrome', package: 'google-chrome-stable',
      mac: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', bundleId: 'com.google.Chrome' },
    edge: { product: 'Microsoft Edge', linux: '/opt/microsoft/msedge/msedge', package: 'microsoft-edge-stable',
      mac: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', bundleId: 'com.microsoft.edgemac' },
    yandex: { product: 'Yandex Browser', linux: '/opt/yandex/browser/yandex_browser', package: 'yandex-browser-stable' },
  } as const;
  const brand = brands[id];
  const wrongBrand = () => new ProbeProblem('Исполняемый файл не подтвердил принадлежность выбранному браузеру.');
  if (process.platform === 'darwin') {
    if (id === 'yandex') throw new ProbeProblem('Нужна подтверждённая проверка издателя Яндекс Браузера для macOS.');
    const macBrand = brands[id];
    if (executable !== macBrand.mac) throw wrongBrand();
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
