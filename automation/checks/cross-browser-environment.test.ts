import { expect, test } from 'bun:test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeRunPlan } from '../runner/planning';

const root = join(import.meta.dir, '../..');

function temporary<T>(use: (directory: string) => T): T {
  const directory = mkdtempSync(join(tmpdir(), 'r7-browser-check-'));
  try { return use(directory); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

test('wrapper preserves argument boundaries and rejects invalid runtime before running a child', () => temporary(directory => {
  cpSync(join(root, 'run-tests'), join(directory, 'run-tests'));
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  for (const name of ['bun', 'docker']) {
    writeFileSync(join(bin, name), '#!/bin/sh\nprintf "<%s>\\n" "$@"\n', { mode: 0o700 });
  }
  const run = (args: string[]) => Bun.spawnSync(['/bin/sh', './run-tests', ...args], {
    cwd: directory, env: { PATH: bin + ':/usr/bin:/bin' }, timeout: 5_000,
  });
  const native = run(['--grep', 'SM (a); $word *', '--runtime', 'native', '--browsers', 'edge,chrome', '']);
  expect(native.exitCode).toBe(0);
  expect(native.stdout.toString().trimEnd().split('\n')).toEqual([
    '<--no-env-file>', '<automation/runner/run.ts>', '<--engine-mode>', '<--grep>', '<SM (a); $word *>', '<--browsers>', '<edge,chrome>', '<>',
  ]);
  const docker = run(['--runtime=docker', '--list', '--browsers=all']);
  expect(docker.exitCode).toBe(0);
  expect(docker.stdout.toString()).toContain('<runner>\n<--engine-mode>\n<--list>\n<--browsers=all>\n');
  for (const runtime of ['native', 'docker']) {
    for (const args of [['--resume-publication', 'private/runs/fixture'], ['--experimental-yandex', '--browsers=yandex']]) {
      const historical = run(['--runtime=' + runtime, ...args]);
      expect(historical.exitCode).toBe(0);
      expect(historical.stdout.toString()).not.toContain('<--engine-mode>');
    }
    const explicit = run(['--runtime=' + runtime, '--engine-mode', '--browsers=all']);
    expect(explicit.stdout.toString().match(/<--engine-mode>/g)).toHaveLength(1);
  }
  for (const args of [['--runtime', 'other'], ['--runtime'], ['--runtime=native', '--runtime=docker']]) {
    const invalid = run(args);
    expect(invalid.exitCode).not.toBe(0);
    expect(invalid.stdout.toString()).toBe('');
    expect(invalid.stderr.toString()).toContain('--runtime');
  }
}));

test('diagnostic wrapper omits private files and inherited credentials in both runtimes', () => temporary(directory => {
  cpSync(join(root, 'run-tests'), join(directory, 'run-tests'));
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  for (const name of ['bun', 'docker']) {
    writeFileSync(join(bin, name), `#!/bin/sh
if [ "$1" = info ]; then printf 'aarch64\\n'; exit 0; fi
printf '<%s>\\n' "$@"
printf 'inherited <%s> <%s> <%s>\\n' "${'${R7_USER1_PASSWORD-}'}" "${'${JUXT_TOKEN_CODEX-}'}" "${'${JUXT_TOKEN-}'}"
`, { mode: 0o700 });
  }
  mkdirSync(join(directory, 'private'));
  writeFileSync(join(directory, 'private/.env.r7'), 'R7_USER1_PASSWORD=fixture-file-credential\n');
  writeFileSync(join(directory, 'private/.env.juxt'), 'JUXT_TOKEN_CODEX=fixture-file-token\n');
  const run = (...args: string[]) => Bun.spawnSync(['/bin/sh', './run-tests', ...args], {
    cwd: directory, timeout: 5_000,
    env: { PATH: bin + ':/usr/bin:/bin', R7_USER1_PASSWORD: 'fixture-password',
      JUXT_TOKEN_CODEX: 'fixture-codex-token', JUXT_TOKEN: 'fixture-token' },
  }).stdout.toString();
  for (const mode of ['--list', '--check-env']) {
    const native = run('--runtime=native', mode, '--browsers=all');
    const docker = run('--runtime=docker', mode, '--browsers=all');
    expect(native).toContain('<automation/runner/run.ts>');
    expect(docker).toContain('</dev/null>');
    expect(native + docker).not.toMatch(/fixture-|private\/\.env/);
    expect(native).toContain('inherited <> <> <>');
    expect(docker).toContain('inherited <> <> <>');
  }
  const ordinary = run('--runtime=docker', '--local');
  expect(ordinary).toContain('<private/.env.r7>');
  expect(ordinary).toContain('<private/.env.juxt>');
  expect(ordinary).toContain('inherited <fixture-password> <fixture-codex-token> <fixture-token>');
}));

test('missing channel never falls back and remaining profiles are probed in order', async () => {
  const { probeBrowsers } = await import('../runner/browser-environment');
  const attempts: unknown[] = [];
  const result = await probeBrowsers(['chrome', 'edge'], {
    launch: async (engine, options) => {
      attempts.push([engine, options.channel, options.executablePath]);
      throw new Error('private executable /personal/location/browser and secret fixture');
    },
  });
  expect(attempts).toEqual([['chromium', 'chrome', undefined], ['chromium', 'msedge', undefined]]);
  expect(result.map(({ id, status }) => [id, status])).toEqual([['chrome', 'blocked'], ['edge', 'blocked']]);
  expect(JSON.stringify(result)).not.toMatch(/personal|fixture/);
});

test('Yandex rejects an unverified executable before launching it', async () => {
  const { probeBrowser } = await import('../runner/browser-environment');
  let launched = false;
  const result = await probeBrowser('yandex', {
    env: { R7_YANDEX_EXECUTABLE: '/bin/sh' },
    launch: async () => { launched = true; throw Error('unexpected launch'); },
  });
  expect(result).toMatchObject({ id: 'yandex', status: 'blocked' });
  expect(JSON.stringify(result)).not.toContain('/bin/sh');
  expect(launched).toBe(false);
});

test.skipIf(process.platform !== 'darwin')('a self-declared macOS Yandex bundle is blocked before launch', async () => {
  const { probeBrowser } = await import('../runner/browser-environment');
  const directory = mkdtempSync(join(tmpdir(), 'r7-yandex-fixture-'));
  try {
    const contents = join(directory, 'Fixture.app', 'Contents');
    mkdirSync(join(contents, 'MacOS'), { recursive: true });
    const executable = join(contents, 'MacOS', 'fixture');
    writeFileSync(executable, '#!/bin/sh\nexit 0\n', { mode: 0o700 });
    writeFileSync(join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
      <plist version="1.0"><dict>
        <key>CFBundleIdentifier</key><string>ru.yandex.desktop.yandex-browser</string>
        <key>CFBundleExecutable</key><string>fixture</string>
        <key>CFBundleShortVersionString</key><string>1.0.0.0</string>
      </dict></plist>`);
    let launched = false;
    const result = await probeBrowser('yandex', {
      env: { R7_YANDEX_EXECUTABLE: executable },
      launch: async () => { launched = true; throw Error('unexpected launch'); },
    });
    expect(result).toMatchObject({ id: 'yandex', status: 'blocked' });
    expect(launched).toBe(false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('native emulation remains unknown when no host translation observation is available', async () => {
  const { browserRuntime } = await import('../runner/browser-evidence');
  expect(browserRuntime({})).toMatchObject({ runtime: 'native', emulation: null });
});

test('native environment evidence rejects an inherited build revision', async () => {
  const { browserRuntime } = await import('../runner/browser-evidence');
  const spoofed = '0'.repeat(40);
  expect(browserRuntime({ R7_RUNNER_RUNTIME: 'native', R7_BUILD_REVISION: spoofed }).codeRevision).not.toBe(spoofed);
});

test('process executable must substantiate the brand and a mismatched process is closed', async () => {
  const { probeBrowser } = await import('../runner/browser-environment');
  let closed = false;
  const result = await probeBrowser('edge', {
    launch: async () => ({
      process: () => ({ pid: process.pid, spawnfile: '/bin/sh', exitCode: null, signalCode: null }),
      version: async () => '158.0.4370.45',
      close: async () => { closed = true; },
    }),
  });
  expect(result).toMatchObject({ id: 'edge', status: 'blocked' });
  expect(JSON.stringify(result)).not.toContain('/bin/sh');
  expect(closed).toBe(true);
});

test('list does not launch browsers and check-env runs before discovery or credentials', async () => {
  const { main } = await import('../runner/run');
  expect(await main(['--list', '--ids', 'SM-0000', '--browsers', 'edge'], async () => {
    throw new Error('list tried to probe a browser');
  })).toBe(0);
  expect(await main(['--check-env', '--browsers', 'firefox,edge'], async ids => {
    expect(ids).toEqual(['firefox', 'edge']);
    return ids.map(id => ({ id, status: 'blocked', reason: 'fixture blocked' }));
  })).toBe(1);
});

test('unavailable browsers block only their setup and product pairs and preserve the full evidence plan', async () => {
  const { applyBrowserAvailability } = await import('../runner/run');
  const { preparationState } = await import('../runner/preparation');
  const caseItem = {
    id: 'RG-0001', title: 'RG-0001 Example', tags: ['@regress', '@accounts-1'],
    file: 'regress/RG-0001-fixture.spec.ts', projects: ['edge', 'chrome'],
  };
  const plan = makeRunPlan([caseItem], { browsers: ['edge', 'chrome'] });
  const { blocked } = preparationState();
  const selected = applyBrowserAvailability(plan, [{ id: 'edge', status: 'blocked', reason: 'fixture blocked' }], blocked);
  expect(plan.expected.map(pair => pair.project)).toEqual(['edge', 'chrome']);
  expect(selected.expected.map(pair => pair.project)).toEqual(['chrome']);
  expect(selected.setupProjects).toEqual(['setup-chrome']);
  expect([...blocked]).toEqual([['SM-0000:setup-edge', 'fixture blocked'], ['RG-0001:edge', 'fixture blocked']]);
});

test('shared run guard retains its owner and never removes a changed owner', async () => {
  const { acquireRunLock, RunLockBusy } = await import('../runner/run-lock');
  temporary(directory => {
    const guard = join(directory, '.runner-active');
    const owner = join(guard, 'owner');
    const release = acquireRunLock(directory);
    expect(() => acquireRunLock(directory)).toThrow(RunLockBusy);
    expect(readFileSync(owner, 'utf8')).not.toBe('');
    release();
    expect(existsSync(guard)).toBe(false);
    const releaseOther = acquireRunLock(directory);
    writeFileSync(owner, 'other owner');
    expect(() => releaseOther()).toThrow();
    expect(readFileSync(owner, 'utf8')).toBe('other owner');
  });
});
