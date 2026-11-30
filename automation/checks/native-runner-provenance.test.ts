import { expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, testEnv } from '../runner/env';
import { runPlaywrightProcess } from '../runner/process';
import { allSpecs, parsePlaywrightReport } from '../runner/run-result';
import { finishNativeLaunch, nativeAnnotation, takeNativeWorkerPid, validateNativeSelection, type NativeLaunch } from '../runner/native-execution';

const systemPath = '/usr/bin:/bin:/usr/sbin:/sbin';

test('a declared native launch does not fall back to Bun from PATH', () => {
  const root = mkdtempSync(join(tmpdir(), 'r7-native-wrapper-'));
  try {
    const marker = join(root, 'sentinel-ran');
    writeFileSync(join(root, 'bun'), '#!/bin/sh\ntouch "$SENTINEL"\n', { mode: 0o700 });
    const child = Bun.spawnSync([join(ROOT, 'run-tests'), '--runtime', 'native', '--list'], {
      env: { PATH: root + ':' + systemPath, R7_NATIVE_CONTROL: join(root, 'missing'), SENTINEL: marker },
    });
    const observed = { exit: child.exitCode, pathSentinelRan: existsSync(marker) };
    expect(observed).toEqual({ exit: 1, pathSentinelRan: false });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the stock CLI forks a worker with native Bun flags and fresh per-CLI caches', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'r7-native-cli-')));
  try {
    const control = join(root, 'control');
    mkdirSync(control, { mode: 0o700 });
    mkdirSync(join(root, 'automation/native'), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
    const config = join(root, 'automation/native/bunfig.toml');
    writeFileSync(config, '[install]\nauto = "disable"\n');
    writeFileSync(join(root, 'playwright.config.ts'), 'export default { testDir: ".", testMatch: "probe.spec.cjs" };');
    writeFileSync(join(root, 'probe.spec.cjs'), `
      const {test} = require('@playwright/test');
      test('record worker runtime', ({}, info) => {
        info.annotations.push({ type: 'worker-runtime', description: JSON.stringify({
          pid: process.pid, ppid: process.ppid, execArgv: process.execArgv,
          home: process.env.HOME, tmp: process.env.TMPDIR, pwCache: process.env.PWTEST_CACHE_DIR,
          installCache: process.env.BUN_INSTALL_CACHE_DIR, transpiler: process.env.BUN_RUNTIME_TRANSPILER_CACHE_PATH,
          path: process.env.PATH, leaked: ['NODE_OPTIONS','R7_NATIVE_CONTROL','R7_NATIVE_NONCE'].filter(k => process.env[k]),
        }) });
      });
    `);
    const launch = {
      root, control, bun: realpathSync(process.execPath),
      cli: join(root, 'node_modules/@playwright/test/cli.js'),
      browserCache: root, launchRef: 'fixture-launch',
    } as NativeLaunch;
    const run = async () => {
      const reply = await runPlaywrightProcess(['--reporter=json'], {
        ...testEnv([]), HOME: root, TMPDIR: root, R7_NATIVE_CONTROL: control, R7_NATIVE_NONCE: 'fixture-nonce',
        NODE_OPTIONS: '--no-warnings', PWTEST_CACHE_DIR: root,
      }, undefined, { cwd: root, launch });
      expect(reply.code).toBe(0);
      const attempt = allSpecs(parsePlaywrightReport(reply.stdout).suites)[0].tests[0].results[0];
      const data = JSON.parse(attempt.annotations.find(annotation => annotation.type === 'worker-runtime')!.description!);
      return { data, cliPid: reply.pid };
    };
    const first = await run();
    expect({
      execArgv: first.data.execArgv, transpiler: first.data.transpiler, isolatedHome: first.data.home !== root,
      isolatedTmp: first.data.tmp !== root, pwCache: !!first.data.pwCache, installCache: !!first.data.installCache,
      fixedPath: first.data.path === systemPath,
    }).toEqual({
      execArgv: ['--no-install', '--no-env-file', '--config=' + config], transpiler: '0',
      isolatedHome: true, isolatedTmp: true, pwCache: true, installCache: true, fixedPath: true,
    });
    expect(first.data.ppid).toBe(first.cliPid);
    expect(first.data.leaked).toEqual([]);
    const second = await run();
    for (const key of ['home', 'tmp', 'pwCache', 'installCache']) {
      expect(first.data[key]).toStartWith(control + '/');
      expect(second.data[key]).toStartWith(control + '/');
      expect(second.data[key]).not.toBe(first.data[key]);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 15_000);

test('only a uniquely annotated worker with the actual CLI as parent is projected', () => {
  const declare = (pid: number, ppid: number) => ({ type: nativeAnnotation, description: JSON.stringify({ pid, ppid }) });
  for (const annotations of [[], [declare(22, 99)], [declare(22, 21), declare(22, 21)],
    [{ type: nativeAnnotation, description: 'malformed' }]]) {
    const attempt = { workerIndex: 2, annotations: [...annotations, { type: 'ordinary' }] };
    expect(takeNativeWorkerPid(attempt, 21)).toBeUndefined();
    expect(attempt.annotations).toEqual([{ type: 'ordinary' }]);
  }
  expect(takeNativeWorkerPid({ workerIndex: 2, annotations: [declare(22, 21)] }, 21)).toBe(22);
});

test('the Runner only accepts a host answer matching its live request and an advertised worker', async () => {
  const operationId = 'c0ba3786-016d-4920-b07a-778333bab550';
  const base = { version: 1 as const, nonce: 'a'.repeat(64), launchRef: '009883d6-3465-4505-9713-547abaeabfe9',
    pid: process.pid, imageSha256: 'b'.repeat(64), operationId };
  const phases = [{ phase: 'setup-webkit', cliPid: 21, workerPids: [22] }];
  const workers = [{ phase: 'setup-webkit', cliPid: 21, workerPid: 22 }];
  const valid = { ...base, workers };
  for (const [overrides, accepts] of [
    [{ nonce: 'stale-nonce' }, false],
    [{ launchRef: 'stale-launch' }, false],
    [{ operationId: '4cdf6c3e-e294-40e8-915b-215c1baa993a' }, false],
    [{ pid: process.pid + 1 }, false],
    [{ imageSha256: 'c'.repeat(64) }, false],
    [{ workers: [{ ...workers[0], cliPid: 23 }] }, false],
    [{ workers: [{ ...workers[0], workerPid: 23 }] }, false],
    [{ workers: [...workers, ...workers] }, false],
    [{}, true],
  ] as const) {
    const control = mkdtempSync(join(tmpdir(), 'r7-native-response-'));
    try {
      const answer = { ...valid, ...overrides };
      const pending = finishNativeLaunch({ ...base, control }, operationId, phases);
      expect(existsSync(join(control, 'request.json'))).toBe(true);
      writeFileSync(join(control, 'confirmation.json'), JSON.stringify(answer), { flag: 'wx' });
      expect(await pending).toEqual(accepts ? valid : undefined);
      expect(await finishNativeLaunch({ ...base, control }, operationId, phases)).toBeUndefined();
    } finally { rmSync(control, { recursive: true, force: true }); }
  }
});

test('native settings read the literal files and both Juxt token names are redacted', () => {
  const root = mkdtempSync(join(tmpdir(), 'r7-native-settings-'));
  try {
    writeFileSync(join(root, '.env.r7'), "BASE_URL='http://127.0.0.1:8123'\n" +
      "CORP_LOGIN_HOST='127.0.0.1'\nR7_USER1_LOGIN=file-login123\n" +
      "R7_USER1_PASSWORD='dummy password'\nR7_USER1_FULL_NAME='Dummy Primary'\n");
    writeFileSync(join(root, '.env.juxt'), 'JUXT_TOKEN_CODEX="dummy-token-code"\n');
    const script = [
      "import {loadRunnerEnv,loadNativeJuxtToken,redact} from './automation/runner/env';",
      'const settings=process.env.R7_N2_TEMP_SETTINGS;',
      'if (!settings) throw Error("missing owned settings fixture");',
      'const env=loadRunnerEnv([1],settings);',
      'loadNativeJuxtToken(settings);',
      'const preferred=redact("x dummy-token-code x");',
      'process.env.JUXT_TOKEN="dummy-token-basic";',
      'console.log(JSON.stringify({',
      '  correctlyLoaded:env.BASE_URL==="http://127.0.0.1:8123" && env.R7_USER1_PASSWORD==="dummy password" &&',
      '    env.R7_USER1_LOGIN==="dummy-env-override",',
      '  preferred, both:redact("dummy-token-code dummy-token-basic")',
      '}));',
    ].join('\n');
    const result = Bun.spawnSync([process.execPath, '--no-env-file', '--eval', script], {
      cwd: ROOT, env: { PATH: systemPath, R7_N2_TEMP_SETTINGS: root, R7_USER1_LOGIN: 'dummy-env-override' },
    });
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout.toString())).toEqual({ correctlyLoaded: true, preferred: 'x *** x', both: '*** ***' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('an actual Playwright resolution from an ancestor is refused before executing the selected spec', async () => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'r7-native-foreign-resolution-')));
  try {
    const payload = join(parent, 'payload');
    const file = 'smoke/SM-0001-fixture.spec.ts';
    const spec = join(payload, 'tests/web-pc', file);
    const external = join(parent, 'node_modules/@playwright/test');
    const module = join(external, 'index.cjs');
    const marker = join(parent, 'executed');
    mkdirSync(join(payload, 'tests/web-pc/smoke'), { recursive: true });
    mkdirSync(external, { recursive: true });
    writeFileSync(join(external, 'package.json'), '{"name":"@playwright/test","main":"index.cjs"}');
    writeFileSync(module, "module.exports = 'external dummy package';");
    writeFileSync(spec, [
      "import '@playwright/test';",
      "import { writeFileSync } from 'node:fs';",
      'writeFileSync(' + JSON.stringify(marker) + ', "product executed");',
    ].join('\n'));
    const expectedRoot = join(payload, 'node_modules/@playwright/test');
    const launch = {
      root: payload, packageRoots: { '@playwright/test': expectedRoot },
      scope: [{ id: 'SM-0001', file: 'tests/web-pc/' + file, project: 'webkit' }],
    } as NativeLaunch;

    expect(realpathSync(createRequire(spec).resolve('@playwright/test'))).toBe(module);
    const executeSelected = async () => {
      validateNativeSelection(launch, [{ id: 'SM-0001', file, project: 'webkit' }]);
      await import(spec);
    };
    await expect(executeSelected()).rejects.toThrow('неверная резолюция теста');
    expect(existsSync(marker)).toBe(false);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});
