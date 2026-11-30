import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { release } from 'node:os';
import packageInfo from '@playwright/test/package.json';
import type { BrowserId, BrowserProfile } from './browsers';
import { ROOT } from './env';

export type BrowserRuntime = {
  runtime: 'native' | 'docker';
  os: string;
  osVersion: string;
  arch: string;
  daemonArch: string | null;
  emulation: boolean | null;
  playwrightVersion: string;
  codeRevision: string | null;
};

export type BrowserEvidence = BrowserRuntime & {
  id: BrowserId;
  engine: BrowserProfile['engine'];
  channel?: BrowserProfile['channel'];
  product: string;
  browserVersion: string;
  engineVersion: string;
  build?: string;
  process: { pid: number; executable: string };
};

export type AttemptProcessRole = 'worker' | 'native-picker';

type AttemptBrowserIdentity = {
  engine: BrowserProfile['engine'];
  channel?: BrowserProfile['channel'];
  product: string;
  image: string;
  build?: string;
  versionSource: 'package' | 'bundle' | 'protocol' | 'playwright-build';
};

export type VerifiedAttemptProcess = AttemptBrowserIdentity & {
  actualBrowser: BrowserId;
  browserVersion: string;
  engineVersion: string;
  launchPid: number;
  browserPid: number;
};

// Executable layout and installed builds for the observed Playwright 1.64.1 distributions.
export function attemptBrowserIdentity(id: BrowserId, role: AttemptProcessRole, os: string, arch: string): AttemptBrowserIdentity | undefined {
  const mac = os === 'darwin';
  const headed = role === 'native-picker';
  if ((!mac && os !== 'linux') || (mac && headed) || (arch !== 'x64' && arch !== 'arm64')) return;
  const brandSource = mac ? 'bundle' : 'package';
  switch (id) {
    case 'chrome':
      return { engine: 'chromium', channel: 'chrome', product: 'Google Chrome', image: mac ? 'Google Chrome' : 'chrome', versionSource: brandSource };
    case 'edge':
      return { engine: 'chromium', channel: 'msedge', product: 'Microsoft Edge', image: mac ? 'Microsoft Edge' : 'msedge', versionSource: brandSource };
    case 'yandex':
      if (mac) return;
      return { engine: 'chromium', product: 'Yandex Browser', image: 'yandex_browser', versionSource: 'package' };
    case 'firefox':
      return { engine: 'firefox', product: 'Playwright Firefox', build: 'firefox-1555',
        image: mac ? 'firefox/Nightly.app/Contents/MacOS/firefox' : 'firefox/firefox', versionSource: 'protocol' };
    case 'webkit':
      return { engine: 'webkit', product: 'Playwright WebKit', build: 'webkit-2370', versionSource: 'playwright-build',
        image: mac ? 'Playwright.app/Contents/MacOS/Playwright' : `minibrowser-${headed ? 'gtk' : 'wpe'}/bin/MiniBrowser` };
    case 'chromium': {
      const platform = mac ? `mac-${arch}` : arch === 'x64' ? 'linux64' : 'linux-arm64';
      if (headed) return { engine: 'chromium', product: 'Playwright Chromium', image: `chrome-${platform}/chrome`,
        build: 'chromium-1248', versionSource: 'protocol' };
      return { engine: 'chromium', product: 'Playwright Chromium Headless Shell', build: 'chromium_headless_shell-1248',
        image: `chrome-headless-shell-${platform}/chrome-headless-shell`, versionSource: 'protocol' };
    }
  }
}

export function isAttemptBrowserVersion(version: unknown): version is string {
  return typeof version === 'string' && version.length <= 64 && /^\d+(?:\.\d+){0,5}(?:[a-zA-Z]\d*)?$/.test(version);
}

export function matchesAttemptBrowserIdentity(observed: VerifiedAttemptProcess, id: BrowserId, role: AttemptProcessRole,
  os: string, arch: string): boolean {
  const expected = attemptBrowserIdentity(id, role, os, arch);
  return !!expected && observed.actualBrowser === id && observed.engine === expected.engine && observed.channel === expected.channel &&
    observed.product === expected.product && observed.image === expected.image && observed.build === expected.build &&
    observed.versionSource === expected.versionSource && isAttemptBrowserVersion(observed.engineVersion) &&
    isAttemptBrowserVersion(observed.browserVersion) && (id === 'yandex' || observed.browserVersion === observed.engineVersion) &&
    (id === 'webkit' ? observed.engineVersion === '27.2' : observed.launchPid === observed.browserPid);
}

export type BrowserAvailability =
  | { id: BrowserId; status: 'available'; evidence: BrowserEvidence }
  | { id: BrowserId; status: 'blocked'; reason: string };

function osVersion(): string {
  try {
    if (process.platform === 'darwin') return execFileSync('/usr/bin/sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim();
    if (process.platform === 'linux') {
      const fields = readFileSync('/etc/os-release', 'utf8');
      const distro = /^ID="?([\w.-]+)"?$/m.exec(fields)?.[1];
      const version = /^VERSION_ID="?([\w.-]+)"?$/m.exec(fields)?.[1];
      if (distro && version) return distro + ' ' + version;
    }
  } catch { /* Kernel release remains available when distribution metadata is absent. */ }
  return release();
}

export type PhaseRevisionBoundary = { before: string | null; after: string | null };
export type AttemptRevisionFact = {
  candidate: string | null;
  confirmed: string | null;
  reason?: 'revision-unconfirmed' | 'revision-drift' | 'revision-dependencies-unverified' | 'revision-build-unverified';
};

export function attemptRevisionFact(runtime: BrowserRuntime, boundary?: PhaseRevisionBoundary, sealedCommit?: string): AttemptRevisionFact {
  const candidate = runtime.codeRevision;
  if (candidate && candidate === sealedCommit) return { candidate, confirmed: candidate };
  if (!boundary || !candidate) return { candidate, confirmed: null, reason: 'revision-unconfirmed' };
  const { before, after } = boundary;
  if (before !== candidate || after !== candidate) return { candidate, confirmed: null, reason: 'revision-drift' };
  // Git/marker snapshots provide a candidate. Neither pins nor the marker bind
  // the installed dependency bytes and the complete executed configuration tree.
  const reason = runtime.runtime === 'docker' ? 'revision-build-unverified' : 'revision-dependencies-unverified';
  return { candidate, confirmed: null, reason };
}

export function phaseCodeRevision(runtime: BrowserRuntime['runtime']): string | null {
  try {
    let revision: string;
    if (runtime === 'docker') {
      revision = readFileSync('/etc/r7-runner-build-revision', 'utf8').trim();
    } else {
      const git = (...args: string[]) => execFileSync('git', ['--no-optional-locks', '-C', ROOT, ...args], {
        env: { PATH: process.env.PATH, HOME: process.env.HOME, LC_ALL: 'C' }, encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'], timeout: 2_000,
      }).trim();
      if (realpathSync(git('rev-parse', '--show-toplevel')) !== realpathSync(ROOT)) return null;
      revision = git('rev-parse', '--verify', 'HEAD');
      if (git('status', '--porcelain=v1', '--untracked-files=normal') || git('rev-parse', '--verify', 'HEAD') !== revision) {
        return null;
      }
    }
    return /^[a-f0-9]{40}$/i.test(revision) ? revision : null;
  } catch {
    return null;
  }
}

export function browserRuntime(env: Readonly<Record<string, string | undefined>> = process.env, nativeCommit?: string): BrowserRuntime {
  const runtime = env.R7_RUNNER_RUNTIME === 'docker' ? 'docker' : 'native';
  const daemonArch = runtime === 'docker' ? new Map([
    ['aarch64', 'arm64'], ['arm64', 'arm64'], ['x86_64', 'x64'], ['amd64', 'x64'],
  ]).get(env.R7_DOCKER_DAEMON_ARCH ?? '') ?? null : null;
  return {
    runtime, os: process.platform, osVersion: osVersion(), arch: process.arch, daemonArch,
    emulation: daemonArch === null ? null : daemonArch !== process.arch,
    playwrightVersion: packageInfo.version,
    codeRevision: runtime === 'native' && nativeCommit ? nativeCommit : phaseCodeRevision(runtime),
  };
}
