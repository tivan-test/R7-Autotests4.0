import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { imageManifest, projectRoots, sealPath, type ImageManifest } from './docker-image-manifest';

export type DockerImageProof = { commit: string; manifestSha256: string };
export type DockerAttemptSource = {
  status: 'verified'; basis: 'immutable-docker-image'; expectedSha256: string; imageSourceSha256: string; manifestSha256: string;
};
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const stateMounts = ['/app/private/auth', '/app/private/runs', '/run/r7-expiry'];
const dockerFiles = ['/etc/hosts', '/etc/hostname', '/etc/resolv.conf'];
export function immutableDockerMounts(mountinfo: string): boolean {
  const seen = new Set<string>();
  for (const line of mountinfo.trim().split('\n')) {
    const [before, after] = line.split(' - ');
    if (!before || !after) return false;
    const [, , , root, target, flags] = before.split(' ');
    const [type] = after.split(' ');
    if (!flags || !target.startsWith('/') || seen.has(target)) return false;
    seen.add(target);
    if (target === '/') {
      if (root !== '/' || !flags.split(',').includes('ro')) return false;
    } else if (target === '/usr/sbin/docker-init') {
      if (root !== '/usr/libexec/docker/docker-init' || !flags.split(',').includes('ro')) return false;
    } else if (target === '/tmp') {
      if (root !== '/' || type !== 'tmpfs' || !flags.split(',').includes('rw')) return false;
    } else if (!stateMounts.includes(target) && !dockerFiles.includes(target) && !/^\/(proc|sys|dev)(\/|$)/.test(target)) {
      return false;
    }
  }
  return ['/', '/tmp', '/proc', ...stateMounts].every(path => seen.has(path));
}

const bootFlags = ['--no-install', '--no-env-file', '--config=/app/automation/native/bunfig.toml', '/app/automation/runner/run.ts'];
function trustedBoot(): boolean {
  const status = readFileSync('/proc/self/status', 'utf8');
  const capabilities = /^CapBnd:\s*([0-9a-f]+)$/m.exec(status);
  // Keep write access to host-owned result/auth directories. Neither capability can change mounts.
  if (!capabilities || (BigInt('0x' + capabilities[1]) & ~0xan) !== 0n || !/^NoNewPrivs:\s*1$/m.test(status)) return false;
  const args = readFileSync('/proc/self/cmdline', 'utf8').split('\0');
  if (realpathSync('/proc/self/exe') !== '/usr/local/bin/bun' || args[0] !== '/usr/local/bin/bun' ||
      !bootFlags.every((flag, i) => args[i + 1] === flag) || process.cwd() !== '/app') return false;
  const env = new Map(readFileSync('/proc/self/environ', 'utf8').split('\0').filter(Boolean).map(pair => {
    const at = pair.indexOf('=');
    return [pair.slice(0, at), pair.slice(at + 1)];
  }));
  const keys = /^(PATH|HOME|TMPDIR|TZ|PLAYWRIGHT_BROWSERS_PATH|BUN_RUNTIME_TRANSPILER_CACHE_PATH|R7_RUNNER_RUNTIME|R7_DOCKER_DAEMON_ARCH|R7_YANDEX_EXECUTABLE|BASE_URL|CORP_LOGIN_HOST|JUXT_TOKEN_CODEX|R7_USER[123]_(LOGIN|PASSWORD|FULL_NAME))$/;
  return [...env.keys()].every(key => keys.test(key)) && env.get('PATH') === '/usr/local/bin:/usr/bin:/bin' &&
    env.get('PLAYWRIGHT_BROWSERS_PATH') === '/ms-playwright' && env.get('R7_RUNNER_RUNTIME') === 'docker' &&
    env.get('BUN_RUNTIME_TRANSPILER_CACHE_PATH') === '0' && env.get('TZ') === 'Europe/Moscow' &&
    /^\/tmp\/r7-home\.[a-zA-Z0-9]+$/.test(env.get('HOME') ?? '') && /^\/tmp\/r7-tmp\.[a-zA-Z0-9]+$/.test(env.get('TMPDIR') ?? '');
}

let verified: DockerImageProof | undefined;
type DockerStatus = ({ verified: true } & DockerImageProof) | { verified: false; reason: string };
export function dockerExecutionStatus(): DockerStatus {
  let reason = 'Runner запущен вне штатного Linux-образа.';
  try {
    if (process.platform !== 'linux' || import.meta.dir !== '/app/automation/runner') return { verified: false, reason };
    reason = 'Корневая ФС, временные каталоги или монтирования Docker не прошли проверку.';
    if (!immutableDockerMounts(readFileSync('/proc/self/mountinfo', 'utf8'))) return { verified: false, reason };
    reason = 'Команда запуска, окружение или полномочия процесса Docker не прошли проверку.';
    if (!trustedBoot()) return { verified: false, reason };
    if (!verified) {
      reason = 'Каталог приложения содержит посторонние файлы.';
      if (readdirSync('/app').some(entry => ![...projectRoots, 'node_modules', 'private'].includes(entry))) return { verified: false, reason };
      reason = 'В образе отсутствует манифест сборки из Git или его не удалось прочитать.';
      const bytes = readFileSync(sealPath);
      const manifest: ImageManifest = JSON.parse(bytes.toString('utf8'));
      reason = 'Файлы образа, Git-редакция или установленные зависимости не совпадают с манифестом.';
      if (!isDeepStrictEqual(manifest, imageManifest(manifest.commit, manifest.gitCommit, manifest.gitTree))) return { verified: false, reason };
      verified = Object.freeze({ commit: manifest.commit, manifestSha256: sha256(bytes) });
    }
    return { verified: true, ...verified };
  } catch { return { verified: false, reason }; }
}

export function readDockerExecution(): DockerImageProof | undefined {
  const status = dockerExecutionStatus();
  if (status.verified) return { commit: status.commit, manifestSha256: status.manifestSha256 };
}

export function dockerCliEnvironment(temp: string, selected: Record<string, string>) {
  const scratch = mkdtempSync(join(temp, 'cli-'));
  const directory = (name: string) => {
    const path = join(scratch, name);
    mkdirSync(path, { mode: 0o700 });
    return path;
  };
  const allowed = /^(R7_USER[123]_(?:LOGIN|PASSWORD|FULL_NAME)|BASE_URL|CORP_LOGIN_HOST|R7_ATTEMPT_PHASE|R7_FAILURE_DIAGNOSTICS_FILE|R7_W19_EXPIRY_STATE|R7_YANDEX_VERIFIED_EXECUTABLE)$/;
  return { scratch, env: { ...Object.fromEntries(Object.entries(selected).filter(([key]) => allowed.test(key))),
    CI: '1', FORCE_COLOR: '0', R7_NO_DOTENV: '1', TZ: 'Europe/Moscow', PATH: '/usr/local/bin:/usr/bin:/bin',
    HOME: directory('home'), TMPDIR: directory('tmp'), PWTEST_CACHE_DIR: directory('pw-cache'), BUN_INSTALL_CACHE_DIR: directory('bun-cache'),
    BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0', PLAYWRIGHT_BROWSERS_PATH: '/ms-playwright' } };
}

export function dockerWorkerSource(absoluteFile: string, file: string): string | undefined {
  if (process.platform !== 'linux' || absoluteFile !== '/app/tests/web-pc/' + file || import.meta.dir !== '/app/automation/runner') return;
  try {
    if (process.env.BUN_RUNTIME_TRANSPILER_CACHE_PATH !== '0' ||
        !/^\/tmp\/r7-tmp\.[A-Za-z0-9]+\/cli-[A-Za-z0-9]+\/pw-cache$/.test(process.env.PWTEST_CACHE_DIR ?? '') ||
        realpathSync(process.argv[1]) !== realpathSync('/app/node_modules/playwright/lib/worker/workerProcessEntry.js') ||
        realpathSync('/proc/self/exe') !== '/usr/local/bin/bun' || process.cwd() !== '/app') return;
    if (realpathSync(absoluteFile) === absoluteFile && lstatSync(absoluteFile).isFile()) return sha256(readFileSync(absoluteFile));
  } catch { /* Missing worker file leaves the attempt unconfirmed. */ }
}
