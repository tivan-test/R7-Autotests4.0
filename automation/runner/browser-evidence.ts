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

function codeRevision(runtime: BrowserRuntime['runtime']): string | null {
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

export function browserRuntime(env: Readonly<Record<string, string | undefined>> = process.env): BrowserRuntime {
  const runtime = env.R7_RUNNER_RUNTIME === 'docker' ? 'docker' : 'native';
  const daemonArch = runtime === 'docker' ? new Map([
    ['aarch64', 'arm64'], ['arm64', 'arm64'], ['x86_64', 'x64'], ['amd64', 'x64'],
  ]).get(env.R7_DOCKER_DAEMON_ARCH ?? '') ?? null : null;
  return {
    runtime, os: process.platform, osVersion: osVersion(), arch: process.arch, daemonArch,
    emulation: daemonArch === null ? null : daemonArch !== process.arch,
    playwrightVersion: packageInfo.version,
    codeRevision: codeRevision(runtime),
  };
}
