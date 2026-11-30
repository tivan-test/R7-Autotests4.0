import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { JSONReport } from '@playwright/test/reporter';
import { capturePhaseSource } from '../runner/attempt-source-evidence';
import { browserRuntime, phaseCodeRevision, type BrowserRuntime } from '../runner/browser-evidence';
import { collectPhaseAttemptFacts, phaseEvidenceAnnotation, phaseEvidenceKey, type NativePhaseCapture } from '../runner/phase-attempt-evidence';
import { runPlaywrightProcess } from '../runner/process';
import { allSpecs, parsePlaywrightReport } from '../runner/run-result';

const repo = realpathSync(join(import.meta.dir, '../..'));
const fixtureRelative = 'automation/checks/fixtures/attempt-source/playwright.config.ts';
const operationId = 'f82c1bf6-64c2-41db-8772-a4354e56a539';
const product = { id: 'SM-0001', file: 'smoke/SM-0001-synthetic.spec.ts', project: 'chromium' };
const setup = { id: 'SM-0000', file: 'setup/SM-0000-synthetic.setup.ts', project: 'setup-chromium' };
const products = { operationId, phase: 'products-0001' };
const sourceKey = 'R7_ATTEMPT_SOURCE';
const runtime = { ...browserRuntime(), codeRevision: null };
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const fixture = readFileSync(join(dirname(join(repo, fixtureRelative)), 'loaded.pw.ts'), 'utf8');
const original = Buffer.from('\uFEFF' + fixture.replaceAll('\n', '\r\n'));
const replacement = Buffer.from(original.toString('utf8').replace("const variant = 'variant-A';", "const variant = 'variant-B';"));

async function isolated(run: (paths: { root: string; env: Record<string, string>; cache: string }) => Promise<void> | void) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'r7-attempt-source-')));
  const root = join(temp, 'repo');
  const cache = join(temp, 'transpiler-cache');
  const home = join(temp, 'home');
  const scratch = join(temp, 'tmp');
  for (const directory of [join(root, dirname(fixtureRelative)), cache, home, scratch]) {
    mkdirSync(directory, { recursive: true });
  }
  try {
    for (const file of ['package.json', 'bun.lock', 'playwright.config.ts', 'automation/settings.env', fixtureRelative]) {
      cpSync(join(repo, file), join(root, file));
    }
    cpSync(join(repo, 'automation/runner'), join(root, 'automation/runner'), { recursive: true });
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), 'dir');
    const env = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, TMPDIR: scratch, R7_NO_DOTENV: '1',
      BASE_URL: 'http://127.0.0.1', CI: '1', FORCE_COLOR: '0', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' };
    await run({ root, env, cache });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function place(root: string, bytes: Buffer, pair = product) {
  const path = join(root, 'tests/web-pc', pair.file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  return path;
}

async function play(root: string, env: Record<string, string>, before: Buffer, options: {
  pair?: typeof product; phase?: typeof products; expected?: Buffer; scope?: string | null; list?: boolean;
  phaseRuntime?: BrowserRuntime; retries?: number;
} = {}) {
  const { pair = product, phase = products, expected = before, list = false, phaseRuntime = runtime } = options;
  const path = place(root, before, pair);
  const scope = { ...phase, ...pair, expectedSha256: sha(expected) };
  const rawScope = options.scope === undefined ? JSON.stringify(scope) : options.scope;
  const revisionBefore = options.phaseRuntime && phaseCodeRevision(phaseRuntime.runtime);
  const reply = await runPlaywrightProcess([
    '--config=' + fixtureRelative, '--project=' + pair.project, '--no-deps', '--reporter=json',
    '--output=' + join(root, 'out'), ...(list ? ['--list'] : []),
    ...(options.retries === undefined ? [] : ['--retries=' + options.retries]),
  ], {
    ...env, [phaseEvidenceKey]: JSON.stringify(phase), ...(rawScope === null ? {} : { [sourceKey]: rawScope }),
    R7_SYNTHETIC_SOURCE_SETUP: pair === setup ? '1' : '0',
  }, undefined, { cwd: root, timeoutMs: 30_000, graceMs: 2_000 });
  expect(reply.timedOut, reply.stderr).toBe(false);
  expect(reply.stderr).toBe('');
  const report = parsePlaywrightReport(reply.stdout);
  const attempts = allSpecs(report.suites).flatMap(spec => spec.tests.flatMap(entry => entry.results));
  const facts = collectPhaseAttemptFacts(phase, report, [pair], phaseRuntime, {
    scope, beforeSha256: sha(before), afterSha256: existsSync(path) ? sha(readFileSync(path)) : undefined,
  }, options.phaseRuntime && { before: revisionBefore ?? null, after: phaseCodeRevision(phaseRuntime.runtime) });
  const executed = attempts.map(attempt => ({
    status: attempt.status,
    result: JSON.parse(attempt.annotations.find(annotation => annotation.type === 'synthetic-source-behavior')?.description ?? 'null'),
    workerIndex: attempt.workerIndex,
    retry: attempt.retry,
  }));
  expect(attempts.flatMap(attempt => attempt.annotations).some(annotation => annotation.type === phaseEvidenceAnnotation)).toBe(false);
  return { executed, facts, code: reply.code, report };
}

test('stock workers retain their own code while drift leaves source unknown', async () => {
  await isolated(async ({ root, env }) => {
    const result = await play(root, { ...env, R7_SYNTHETIC_SOURCE_CHANGE: '1' }, original);
    expect(result.code).toBe(0);
    expect(result.executed).toMatchObject([
      { status: 'failed', retry: 0, result: { variant: 'variant-A', diskSha256: sha(replacement) } },
      { status: 'passed', retry: 1, result: { variant: 'variant-B', diskSha256: sha(replacement) } },
    ]);
    expect(result.executed[0].workerIndex).not.toBe(result.executed[1].workerIndex);
    expect(result.executed[0].result.pid).not.toBe(result.executed[1].result.pid);
    expect(result.facts).toMatchObject([
      { key: { ...products, retry: 0, workerIndex: result.executed[0].workerIndex },
        source: { status: 'unknown', expectedSha256: sha(original), reason: 'source-drift' } },
      { key: { ...products, retry: 1, workerIndex: result.executed[1].workerIndex },
        source: { status: 'unknown', expectedSha256: sha(original), reason: 'source-drift' } },
    ]);
    for (const fact of result.facts) expect(fact.source).not.toHaveProperty('observedSha256');
  });
}, 30_000);

test('setup and a separate product phase retain the catalog SHA without claiming loaded bytes', async () => {
  await isolated(async ({ root, env }) => {
    for (const [pair, phase] of [[setup, { operationId, phase: setup.project }], [product, products]] as const) {
      const result = await play(root, env, original, { pair, phase });
      expect(result.code).toBe(0);
      expect(result.executed).toMatchObject([{ status: 'passed', result: { variant: 'variant-A', diskSha256: sha(original) } }]);
      expect(result.facts).toMatchObject([{ caseId: pair.id, key: { ...phase, project: pair.project, workerIndex: 0, retry: 0 },
        source: { status: 'unknown', expectedSha256: sha(original), reason: 'source-loader-unavailable' },
        processes: [], revision: { candidate: null, confirmed: null },
      }]);
    }
  });
}, 30_000);

test('a missing or malformed worker scope and invalid UTF-8 retain stock outcomes without a loaded digest', async () => {
  await isolated(async ({ root, env }) => {
    for (const scope of [null, '{malformed', JSON.stringify({ ...products, ...product, file: '../' + product.file, expectedSha256: sha(original) })]) {
      const result = await play(root, env, original, { scope });
      expect(result.code).toBe(0);
      expect(result.executed).toMatchObject([{ status: 'passed', result: { variant: 'variant-A' } }]);
      expect(result.facts[0].source).toEqual({ status: 'unknown', expectedSha256: sha(original), reason: 'source-loader-unavailable' });
    }
    const invalid = Buffer.concat([original, Buffer.from('// '), Buffer.from([0x80]), Buffer.from('\r\n')]);
    expect(Buffer.from(invalid.toString('utf8')).equals(invalid)).toBe(false);
    const stock = await play(root, env, invalid, { scope: null });
    const observed = await play(root, env, invalid);
    expect(stock.code).toBe(0);
    const attemptErrors = allSpecs(observed.report.suites).flatMap(spec => spec.tests.flatMap(entry =>
      entry.results.flatMap(result => result.errors)));
    expect(observed.code, JSON.stringify([...observed.report.errors, ...attemptErrors])).toBe(stock.code);
    expect(observed.executed.map(entry => [entry.status, entry.result.variant]))
      .toEqual(stock.executed.map(entry => [entry.status, entry.result.variant]));
    expect(observed.facts[0].source).toEqual({ status: 'unknown', expectedSha256: sha(invalid), reason: 'source-loader-unavailable' });
  });
}, 30_000);

test('a verified browser survives an untrusted source digest and a bad shared key cannot attest a process', () => {
  const id = 'a1234567890123456789-b1234567890123456789';
  const environment = { ...runtime, os: 'darwin', arch: 'arm64' };
  const pair = { ...product, project: 'firefox' };
  const key = { ...products, project: pair.project, testId: id, workerIndex: 0, retry: 0 };
  const browser = { ordinal: 1, role: 'worker', status: 'verified', actualBrowser: 'firefox', engine: 'firefox',
    launchPid: 20, browserPid: 20, image: 'firefox/Nightly.app/Contents/MacOS/firefox', engineVersion: '157.0', browserVersion: '157.0',
    product: 'Playwright Firefox', build: 'firefox-1555', versionSource: 'protocol' } as const;
  const worker = { key, caseId: pair.id, file: pair.file, observedAt: '2026-11-30T00:00:01.000Z',
    runtime: { os: environment.os, arch: environment.arch, playwrightVersion: '1.64.1' },
    loadedSha256: sha(original), processes: [browser] };
  function collect(record: unknown, copies = 1, annotations = 1) {
    const entries = Array.from({ length: annotations }, () => ({ type: phaseEvidenceAnnotation, description: JSON.stringify(record) }));
    const results = Array.from({ length: copies }, () => ({ ...key, status: 'failed', annotations: entries }));
    const report = { suites: [{ specs: [{ id, title: 'SM-0001 Result', file: pair.file,
      tests: [{ projectName: pair.project, annotations: entries, results }],
    }] }] } as unknown as JSONReport;
    const facts = collectPhaseAttemptFacts(products, report, [pair], environment, {
      scope: { ...products, ...pair, expectedSha256: sha(original) }, beforeSha256: sha(original), afterSha256: sha(original),
    });
    expect(results.map(result => result.status)).toEqual(Array.from({ length: copies }, () => 'failed'));
    return facts;
  }
  for (const loadedSha256 of [sha(original), 'unsafe /synthetic/path']) {
    const fact = collect({ ...worker, loadedSha256 })[0];
    expect(fact.processes).toEqual([browser]);
    expect(fact.source).toEqual({ status: 'unknown', expectedSha256: sha(original), reason: 'source-loader-unavailable' });
  }
  expect(collect({ ...worker, processes: [{ ...browser, image: 'wrong' }] })[0]).toMatchObject({
    processes: [], processReason: 'annotation-invalid', source: { status: 'unknown', expectedSha256: sha(original) },
  });
  for (const facts of [collect({ ...worker, key: { ...key, retry: 1 } }), collect(worker, 2), collect(worker, 1, 2)]) {
    for (const fact of facts) {
      expect(fact.processes).toEqual([]);
      expect(fact.source).toMatchObject({ status: 'unknown' });
      expect(fact.source).not.toHaveProperty('observedSha256');
    }
  }
});

test('a privately warmed Bun cache leaves source unknown when the phase executes replacement code', async () => {
  await isolated(async ({ root, env, cache }) => {
    const padded = Buffer.concat([original, Buffer.from('// ' + 'padding '.repeat(900) + '\r\n')]);
    const updated = Buffer.from(padded.toString('utf8').replace("const variant = 'variant-A';", "const variant = 'variant-B';"));
    expect(padded.length).toBeGreaterThan(4096);
    const warm = await play(root, { ...env, BUN_RUNTIME_TRANSPILER_CACHE_PATH: cache }, padded, { scope: null, list: true });
    expect(warm.code).toBe(0);
    const entries = readdirSync(cache, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
    expect(entries.some(entry => readFileSync(join(entry.parentPath, entry.name)).includes(Buffer.from('variant-A')))).toBe(true);
    const run = await play(root, env, updated);
    expect(run.code).toBe(0);
    expect(run.executed).toMatchObject([{ status: 'passed', result: { variant: 'variant-B' } }]);
    expect(run.facts[0].source).toEqual({ status: 'unknown', expectedSha256: sha(updated), reason: 'source-loader-unavailable' });
  });
}, 30_000);

test('phase source boundaries require a unique matching catalog record and reject symlink escape', async () => {
  await isolated(({ root }) => {
    const path = place(root, original);
    const entry = { id: product.id, file: 'tests/web-pc/' + product.file, sourceSha256: sha(original) };
    expect(capturePhaseSource(root, products, [product], [entry])).toEqual({
      scope: { ...products, ...product, expectedSha256: entry.sourceSha256 },
      beforeSha256: entry.sourceSha256,
    });
    expect(capturePhaseSource(root, products, [product], [entry, entry])).toBeUndefined();
    expect(capturePhaseSource(root, products, [product], [{ ...entry, file: 'tests/web-pc/other.ts' }])).toBeUndefined();
    const outside = join(dirname(root), 'outside.ts');
    writeFileSync(outside, original);
    unlinkSync(path);
    symlinkSync(outside, path);
    expect(capturePhaseSource(root, products, [product], [entry])?.beforeSha256).toBeUndefined();
  });
});

test('a changed file before spawn reports disk drift and no loaded SHA', async () => {
  await isolated(async ({ root, env }) => {
    const changed = await play(root, env, replacement, { expected: original });
    expect(changed.code).toBe(0);
    expect(changed.executed).toMatchObject([{ status: 'passed', result: { variant: 'variant-B' } }]);
    expect(changed.facts[0].source).toEqual({
      status: 'unknown', expectedSha256: sha(original), reason: 'source-drift',
    });
  });
}, 30_000);

test('a warm alias retains the stock outcome and unknown source', async () => {
  await isolated(async ({ root, env }) => {
    const aliasEnv = { ...env, R7_SYNTHETIC_SOURCE_ALIAS: '1' };
    const stock = await play(root, aliasEnv, original, { scope: null });
    const observed = await play(root, aliasEnv, original);
    expect(stock.code).toBe(0);
    expect(observed.code).toBe(stock.code);
    expect(observed.executed).toMatchObject([{ status: 'passed' }]);
    expect(observed.facts[0].source).toEqual({ status: 'unknown', expectedSha256: sha(original), reason: 'source-loader-unavailable' });
  });
}, 30_000);

for (const route of ['require', 'import', 'query']) {
  test(`a real ${route} reload retains stock changed bytes, invalid bytes and missing-file errors`, async () => {
    await isolated(async ({ root, env }) => {
      for (const change of ['valid', 'invalid', 'missing']) {
        const reloadEnv = { ...env, R7_SYNTHETIC_SOURCE_RELOAD: route, R7_SYNTHETIC_SOURCE_RELOAD_CHANGE: change };
        const stock = await play(root, reloadEnv, original, { scope: null, retries: 0 });
        const candidate = await play(root, reloadEnv, original, { retries: 0 });
        const actual = (result: typeof stock) => result.executed.map(entry => ({
          status: entry.status, reload: entry.result?.reloaded,
        }));
        expect(stock.code, JSON.stringify(actual(stock))).toBe(0);
        expect(actual(candidate), `${route}/${change}: ${JSON.stringify(actual(candidate))}`).toEqual(actual(stock));
        expect(candidate.code).toBe(stock.code);
        expect(candidate.facts[0].source).toMatchObject({ status: 'unknown' });
        expect(candidate.facts[0].source).not.toHaveProperty('observedSha256');
      }
    });
  }, 60_000);
}

test.skipIf(process.env.R7_TEST_ATTEMPT_SOURCE_DOCKER !== '1')('an overlaid run retains only the Docker build candidate', async () => {
  await isolated(async ({ root, env }) => {
    const phaseRuntime = browserRuntime();
    expect(phaseRuntime.runtime).toBe('docker');
    expect(phaseRuntime.codeRevision).toBe('80a20692c7e1ba8824940c42b7bec9e282080dae');
    const result = await play(root, {
      ...env, PLAYWRIGHT_BROWSERS_PATH: '/ms-playwright', R7_SYNTHETIC_SOURCE_BROWSER: 'chromium',
    }, original, { phaseRuntime });
    expect(result.code, JSON.stringify(result.report.errors)).toBe(0);
    expect(result.facts[0].source).not.toHaveProperty('observedSha256');
    expect(result.facts).toMatchObject([{
      source: { status: 'unknown', expectedSha256: sha(original), reason: 'source-loader-unavailable' },
      revision: { candidate: phaseRuntime.codeRevision, confirmed: null, reason: 'revision-build-unverified' },
      processes: [{ role: 'worker', status: 'unknown', reason: 'guest-main-unverified', osImage: 'rosetta' }],
    }]);
  });
}, 60_000);

test.skipIf(process.env.R7_TEST_ATTEMPT_SOURCE_NATIVE !== '1')('one real native browser retains its process fact with source unknown', async () => {
  await isolated(async ({ root, env }) => {
    const pair = { ...product, project: 'chrome' };
    const result = await play(root, { ...env, R7_SYNTHETIC_SOURCE_BROWSER: 'chrome' }, original, { pair });
    expect(result.code, JSON.stringify(result.report.errors)).toBe(0);
    expect(result.executed).toMatchObject([{ status: 'passed', workerIndex: 0, retry: 0 }]);
    expect(result.facts[0].source).not.toHaveProperty('observedSha256');
    expect(result.facts).toMatchObject([{
      caseId: pair.id, key: { ...products, project: pair.project, workerIndex: 0, retry: 0 },
      source: { status: 'unknown', expectedSha256: sha(original), reason: 'source-loader-unavailable' },
      processes: [{ role: 'worker', status: 'verified', actualBrowser: 'chrome' }],
    }]);
  });
}, 60_000);

test('a reached native worker produces a conditional source fact independently of browser observation', () => {
  const phase = { operationId: '01234567-aaaa-bbbb-cccc-0123456789ab', phase: 'products-0001' };
  const pair = { ...product, project: 'webkit' };
  const launchRef = 'ffa46f6a-0294-4e31-a076-c2909de32207';
  const root = '/synthetic/mount/payload';
  const control = '/synthetic/mount/control';
  const packageRoots = {
    '@playwright/test': root + '/node_modules/@playwright/test', playwright: root + '/node_modules/playwright',
    'playwright-core': root + '/node_modules/playwright-core', dotenv: root + '/node_modules/dotenv',
  };
  const bun = root + '/runtime/bin/bun';
  const worker = packageRoots.playwright + '/lib/worker/workerProcessEntry.js';
  const cliPid = 21, pid = 22;
  const expectedSha256 = sha(original);
  const launch = { launchRef, root, control, bun, worker, packageRoots,
    scope: [{ ...pair, file: 'tests/web-pc/' + pair.file, sourceSha256: expectedSha256 }] };
  const testId = 'a'.repeat(20) + '-' + 'b'.repeat(20);
  const key = { ...phase, project: pair.project, testId, workerIndex: 2, retry: 0 };
  const claim = {
    key, caseId: pair.id, launchRef, pid, ppid: cliPid, declaration: root + '/tests/web-pc/' + pair.file,
    entry: root + '/tests/web-pc/' + pair.file, cwd: root, bun, worker,
    flags: ['--no-install', '--no-env-file', '--config=' + root + '/automation/native/bunfig.toml'],
    packages: Object.fromEntries(Object.entries(packageRoots).map(([name, path]) => [name, path + '/index.js'])),
    cache: Object.fromEntries(['home', 'tmp', 'pw-cache', 'bun-cache'].map(name => [name, control + '/cli-fixture/' + name])),
    transpilerDisabled: true,
  };
  const environment = { ...runtime, os: 'darwin', arch: 'arm64' };
  const boundary = { scope: { ...phase, ...pair, expectedSha256 }, beforeSha256: expectedSha256, afterSha256: expectedSha256 };

  function collect(input = claim, boundaries: { beforeSha256?: string; afterSha256?: string } = boundary,
    { copies = 1, claimCount = 1, scope = launch.scope } = {}) {
    const annotations = Array.from({ length: claimCount }, () =>
      ({ type: 'r7-native-source-v1', description: JSON.stringify(input) }));
    const raw = { ...key, status: 'passed', annotations: [...annotations, { type: 'ordinary' }] };
    const test = { projectName: pair.project, annotations, results: [raw] };
    const spec = { id: testId, title: pair.id + ' Result', file: pair.file, tests: [test] };
    const extra = structuredClone(spec);
    extra.file = 'smoke/outside.ts';
    const report = { suites: [{ specs: copies === 1 ? [spec] : [spec, extra] }] } as unknown as JSONReport;
    const candidates: NativePhaseCapture['candidates'] = new Map();
    const [fact] = collectPhaseAttemptFacts(phase, report, [pair], environment, { scope: boundary.scope,
      beforeSha256: boundaries.beforeSha256, afterSha256: boundaries.afterSha256 }, undefined,
    { launch: { ...launch, scope }, cliPid, candidates });
    expect(raw.annotations).toEqual([{ type: 'ordinary' }]);
    expect(test.annotations).toEqual([]);
    if (copies === 2) {
      expect(extra.tests[0].results[0].annotations).toEqual([{ type: 'ordinary' }]);
      expect(extra.tests[0].annotations).toEqual([]);
    }
    return { fact, candidate: candidates.get(fact) };
  }
  const { fact, candidate } = collect();
  expect(fact).toMatchObject({ processReason: 'observation-missing', source: { status: 'unknown' } });
  expect(candidate).toMatchObject({ workerPid: pid, source: {
    status: 'verified', basis: 'immutable-native-image', expectedSha256, imageSourceSha256: expectedSha256, launchRef,
  } });
  for (const boundaries of [{ beforeSha256: expectedSha256 }, { afterSha256: expectedSha256 }]) {
    expect(collect(claim, boundaries).candidate?.source).toMatchObject({ status: 'unknown' });
  }
  expect(collect(claim, { ...boundary, afterSha256: '0'.repeat(64) }).candidate?.source)
    .toMatchObject({ status: 'unknown', reason: 'source-drift' });
  const drift = [{ ...launch.scope[0], sourceSha256: '0'.repeat(64) }];
  expect(collect(claim, boundary, { scope: drift }).candidate?.source).toMatchObject({ status: 'unknown', reason: 'source-drift' });
  for (const altered of [{ ...claim, declaration: root + '/tests/web-pc/helper.ts' }, { ...claim, entry: root + '/entry.ts' }]) {
    expect(collect(altered).candidate?.source).toMatchObject({ status: 'unknown' });
  }
  for (const wrongKey of [
    { operationId: '01234567-bbbb-cccc-dddd-0123456789ab' }, { phase: 'products-0002' },
    { project: 'firefox' }, { testId: 'c'.repeat(20) + '-' + 'd'.repeat(20) }, { workerIndex: 3 }, { retry: 1 },
  ]) expect(collect({ ...claim, key: { ...key, ...wrongKey } }).candidate).toBeUndefined();
  for (const altered of [
    { ...claim, launchRef: phase.operationId }, { ...claim, ppid: cliPid + 5 }, { ...claim, pid: cliPid },
    { ...claim, flags: [] }, { ...claim, cwd: '/synthetic/other' },
    { ...claim, packages: { ...claim.packages, playwright: '/outside/index.js' } },
    { ...claim, cache: { ...claim.cache, 'pw-cache': '/outside/cache' } },
  ]) expect(collect(altered).candidate).toBeUndefined();
  for (const claimCount of [0, 2]) expect(collect(claim, boundary, { claimCount }).candidate).toBeUndefined();
  for (const scope of [[], [...launch.scope, ...launch.scope]]) {
    expect(collect(claim, boundary, { scope }).candidate).toBeUndefined();
  }
  const duplicate = collect(claim, boundary, { copies: 2 });
  expect(duplicate.fact.processReason).toBe('duplicate-attempt');
  expect(duplicate.candidate).toBeUndefined();
});
