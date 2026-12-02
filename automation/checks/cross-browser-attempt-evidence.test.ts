import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { firefox } from '@playwright/test';
import type { JSONReport, JSONReportTestResult } from '@playwright/test/reporter';
import { attemptBrowserIdentity, browserRuntime } from '../runner/browser-evidence';
import { resolveManagedAttemptImage } from '../runner/browser-environment';
import { confirmBrowserProcessImage } from '../runner/browser-process-image';
import { collectPhaseAttemptFacts } from '../runner/phase-attempt-evidence';
import { allSpecs, parsePlaywrightReport } from '../runner/run-result';
import { testEnv } from '../runner/env';
import { runPlaywrightProcess } from '../runner/process';

const operationId = 'f82c1bf6-64c2-41db-8772-a4354e56a539';
const annotation = 'r7-browser-attempt-v1';
const selected = process.env.R7_TEST_PHASE_PROCESSES?.split(',') ?? [];
const translated = process.env.R7_TEST_PHASE_ROSETTA === '1';

async function play(project: string, phase: string, title: string, cache?: string) {
  const output = await mkdtemp(join(tmpdir(), 'r7-phase-evidence-'));
  try {
    const result = await runPlaywrightProcess([
      '--config=automation/checks/fixtures/attempt-evidence/playwright.config.ts',
      `--project=${project}`, `--grep=${title}`, '--reporter=json', `--output=${output}`,
    ], {
      ...testEnv([]), BASE_URL: 'http://127.0.0.1', R7_NO_DOTENV: '1',
      R7_ATTEMPT_PHASE: JSON.stringify({ operationId, phase }),
      ...(cache && { PLAYWRIGHT_BROWSERS_PATH: cache }),
    }, undefined, { timeoutMs: 40_000 });
    expect(result.stderr).toBe('');
    const report = parsePlaywrightReport(result.stdout);
    const [spec, ...extra] = allSpecs(report.suites);
    if (result.code !== 0) throw Error(result.stdout.slice(-12_000));
    expect(extra).toHaveLength(0);
    return { spec, report };
  } finally {
    await rm(output, { force: true, recursive: true });
  }
}

function during(attempt: JSONReportTestResult) {
  const attached = attempt.annotations.filter(item => item.type === annotation);
  expect(attached).toHaveLength(1);
  return JSON.parse(attached[0].description!);
}

function assertProcess(process: ReturnType<typeof during>['processes'][number], browser: string, role: string) {
  if (translated) {
    expect(process).toMatchObject({ role, status: 'unknown', reason: 'guest-main-unverified', osImage: 'rosetta' });
    expect(process).not.toHaveProperty('actualBrowser');
  } else {
    expect(process).toMatchObject({ role, status: 'verified', actualBrowser: browser });
    expect(process.browserPid).toBeGreaterThan(0);
  }
  expect(process.launchPid).toBeGreaterThan(0);
  return translated ? process.launchPid : process.browserPid;
}

test.skipIf(!selected.length)('actual browser contexts bind a process to each selected phase and retry', async () => {
  for (const browser of selected) {
    const { spec: setup } = await play(`setup-${browser}`, `setup-${browser}`, 'setup context');
    const { spec: product, report } = await play(browser, 'products-0001', 'product retry and contexts');
    const first = setup.tests[0].results;
    const attempts = product.tests[0].results;
    expect(first.map(attempt => attempt.status)).toEqual(['passed']);
    expect(attempts.map(attempt => attempt.status)).toEqual(['failed', 'passed']);
    const evidence = [...first, ...attempts].map(during);
    expect(evidence.map(e => e.key)).toEqual([
      { operationId, phase: `setup-${browser}`, project: `setup-${browser}`, testId: setup.id, workerIndex: 0, retry: 0 },
      { operationId, phase: 'products-0001', project: browser, testId: product.id, workerIndex: 0, retry: 0 },
      { operationId, phase: 'products-0001', project: browser, testId: product.id, workerIndex: 1, retry: 1 },
    ]);
    const pids = evidence.map(observation => {
      expect(observation.processes).toHaveLength(1);
      return assertProcess(observation.processes[0], browser, 'worker');
    });
    expect(new Set(pids).size).toBe(3);
    const facts = collectPhaseAttemptFacts({ operationId, phase: 'products-0001' }, report,
      [{ id: 'SM-0001', project: browser, file: product.file }], browserRuntime());
    expect(facts.map(({ key, processes }) => ({ key, processes }))).toEqual(evidence.slice(1).map(({ key, processes }) => ({ key, processes })));
    expect(facts.every(fact => fact.source.status === 'unknown' && fact.revision.confirmed === null)).toBe(true);
    expect(JSON.stringify(report)).not.toContain(annotation);
    expect(JSON.stringify(facts)).not.toContain('/run/rosetta/rosetta');
    console.log(`${browser}: setup and retry ${translated ? 'guest-main-unverified' : 'verified'}`);
  }
}, 160_000);

test.skipIf(process.env.R7_TEST_PHASE_CACHE !== '1')('a Firefox revision symlink cannot escape the registered cache', async () => {
  const registered = firefox.executablePath();
  const match = /^(.*)\/(firefox-\d+)\//.exec(registered);
  if (!match) throw Error(`Unexpected Firefox registry layout: ${registered}`);
  const [, installed, build] = match;
  const root = await mkdtemp(join(tmpdir(), 'r7-firefox-cache-'));
  try {
    const linkedRoot = join(root, 'linked-cache');
    await symlink(installed, linkedRoot, 'dir');
    const wholeCache = during((await play('setup-firefox', 'setup-firefox', 'setup context', linkedRoot)).spec.tests[0].results[0]);
    expect(wholeCache.processes[0]).toMatchObject({ status: 'verified', actualBrowser: 'firefox', build });

    const escaped = join(root, 'escaped-cache');
    await mkdir(escaped);
    await symlink(join(installed, build), join(escaped, build), 'dir');
    const region = during((await play('setup-firefox', 'setup-firefox', 'setup context', escaped)).spec.tests[0].results[0]);
    expect(region.processes[0]).toMatchObject({ status: 'unknown', reason: 'process-unconfirmed' });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);

test('a revision link cannot substitute another numeric Playwright build', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'r7-registry-revision-'));
  try {
    const cache = await realpath(temp);
    const expected = attemptBrowserIdentity('firefox', 'worker', 'linux', 'x64')!;
    await mkdir(join(cache, 'firefox-9999', 'firefox'), { recursive: true });
    const other = join(cache, 'firefox-9999', expected.image);
    await writeFile(other, 'synthetic browser');
    await symlink(join(cache, 'firefox-9999'), join(cache, 'firefox-1555'), 'dir');
    const registered = join(cache, 'firefox-1555', expected.image);
    expect(await realpath(registered)).toBe(other);
    expect(await resolveManagedAttemptImage(registered, 'firefox', expected)).toBeUndefined();
    expect(await resolveManagedAttemptImage(other, 'firefox', expected)).toBeUndefined();
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

const native = process.env.R7_TEST_PHASE_NATIVE?.split(',') ?? [];
test.skipIf(!native.length)('the native picker binds its distinct headed browser to the same attempt', async () => {
  for (const browser of native) {
    const { spec } = await play(browser, 'products-0002', 'separate native picker browser');
    const evidence = during(spec.tests[0].results[0]);
    expect(evidence.processes).toHaveLength(2);
    expect(assertProcess(evidence.processes[0], browser, 'worker')).not.toBe(assertProcess(evidence.processes[1], browser, 'native-picker'));
    console.log(`${browser}: headed helper and distinct worker ${translated ? 'guest-main-unverified' : 'verified'}`);
  }
}, 160_000);

test('image attribution requires a stable directly observed image or one stable launcher descendant', async () => {
  const image = '/installed/WebKit/MiniBrowser';
  const launcher = { pid: 10, parentPid: 9, image: '/usr/bin/bash', birth: '11' };
  const browser = { pid: 11, parentPid: 10, image, birth: '12' };
  const sibling = { ...browser, pid: 12, birth: '13' };
  expect(await confirmBrowserProcessImage(10, [image], true, async () => [[launcher, browser], [launcher, browser]])).toEqual({ process: browser });
  expect(await confirmBrowserProcessImage(10, [image], false, async () => [[launcher, browser], [launcher, browser]])).toBeUndefined();
  expect(await confirmBrowserProcessImage(10, [image], true, async () => [[launcher, browser], [launcher, { ...browser, birth: '14' }]])).toBeUndefined();
  expect(await confirmBrowserProcessImage(10, [image], true, async () => [[launcher, browser, sibling], [launcher, browser, sibling]])).toBeUndefined();
  expect(await confirmBrowserProcessImage(10, [image], true, async () => [[launcher, browser], [launcher]])).toBeUndefined();
  const translator = { ...launcher, image: '/run/rosetta/rosetta' };
  expect(await confirmBrowserProcessImage(10, [image], true, async () => [[translator, browser], [translator, browser]])).toEqual({ emulator: 'rosetta' });
});

test('branding metadata cannot verify a process that vanishes or is replaced while it is read', async () => {
  const process = { pid: 45, parentPid: 12, birth: '100', image: '/fixture/Brand' };
  for (const next of [process, undefined, { ...process, birth: '200' }, { ...process, image: '/fixture/another' }]) {
    let metadataRead = false;
    const after = next ? [next] : [];
    const observed = await confirmBrowserProcessImage(45, [process.image], false,
      async () => metadataRead ? [after, after] : [[process], [process]],
      async () => { metadataRead = true; });
    expect(observed).toEqual(next === process ? { process } : undefined);
    expect(metadataRead).toBe(true);
  }
});

test('phase collection rejects cross-attempt or duplicate evidence while retaining the Playwright outcome', () => {
  const envelope = { operationId, phase: 'products-0001' };
  const pair = { id: 'SM-0001', project: 'webkit', file: 'smoke/SM-0001-example.spec.ts' };
  const key = { ...envelope, project: pair.project, testId: 'a1234567890123456789-b1234567890123456789', workerIndex: 1, retry: 0 };
  const runtime = { runtime: 'native' as const, os: 'darwin', osVersion: '26', arch: 'arm64', daemonArch: null,
    emulation: null, playwrightVersion: '1.64.1', codeRevision: '1234567890abcdef1234567890abcdef12345678' };
  const worker = { ordinal: 1, role: 'worker', status: 'verified', actualBrowser: 'webkit', engine: 'webkit',
    launchPid: 100, browserPid: 101, image: 'Playwright.app/Contents/MacOS/Playwright', engineVersion: '27.2', browserVersion: '27.2',
    product: 'Playwright WebKit', build: 'webkit-2370', versionSource: 'playwright-build' };
  const observation = { key, caseId: pair.id, file: pair.file, observedAt: '2026-11-30T00:00:01.000Z',
    runtime: { os: runtime.os, arch: runtime.arch, playwrightVersion: runtime.playwrightVersion },
    processes: [worker, { ordinal: 2, role: 'native-picker', status: 'pending' }], rawPath: '/local/secret/path' };
  function read(rawEntries: unknown[], copies = 1, specId = key.testId, project = pair.project) {
    const annotations = rawEntries.map(raw => ({ type: annotation, description: JSON.stringify(raw) }));
    const results = Array.from({ length: copies }, () => ({ workerIndex: 1, retry: 0, status: 'failed', annotations }));
    const report = { suites: [{ specs: [{ id: specId, title: 'SM-0001 Example', file: pair.file,
      tests: [{ projectName: project, annotations: [...annotations, { type: 'issue' }], results }],
    }] }] } as unknown as JSONReport;
    const facts = collectPhaseAttemptFacts(envelope, report, [{ ...pair, project }], runtime);
    const [spec] = allSpecs(report.suites);
    expect(spec.tests[0].annotations).toEqual([{ type: 'issue' }]);
    expect((spec.tests[0].results.map(({ status, annotations }) => [status, annotations])))
      .toEqual(Array.from({ length: copies }, () => ['failed', []]));
    return facts;
  }

  const [fact] = read([observation]);
  expect(fact).toMatchObject({ key, caseId: pair.id, processes: [worker,
    { ordinal: 2, role: 'native-picker', status: 'unknown', reason: 'observation-incomplete' }],
    source: { status: 'unknown' }, revision: { candidate: runtime.codeRevision, confirmed: null },
  });
  expect(JSON.stringify(fact)).not.toContain(observation.rawPath);
  expect(read([])[0]).toMatchObject({ processes: [], processReason: 'observation-missing' });
  for (const wrong of [{ retry: 1 }, { workerIndex: 0 }, { project: 'firefox' }, { phase: 'products-0002' },
    { operationId: 'cb75143c-fd86-48bf-8da2-272b56490102' }, { testId: 'another-test' }]) {
    expect(read([{ ...observation, key: { ...key, ...wrong } }])[0]).toMatchObject({ processes: [], processReason: 'annotation-invalid' });
  }
  expect(read([{ ...observation, file: 'another.spec.ts' }])[0]).toMatchObject({ processes: [], processReason: 'annotation-invalid' });
  expect(read([observation, observation])[0]).toMatchObject({ processes: [], processReason: 'annotation-invalid' });
  expect(read([observation], 2).every(row => !row.processes.length && row.processReason === 'duplicate-attempt')).toBe(true);

  const nativeOnly = { type: 'r7-native-source-v1', description: 'invalid claim from another attempt' };
  const entry = { ...key, status: 'failed', annotations: [{ type: annotation, description: JSON.stringify(observation) }] };
  const outside = { ...entry, annotations: [nativeOnly] };
  const selectedSpec = { id: key.testId, title: pair.id + ' Example', file: pair.file,
    tests: [{ projectName: pair.project, annotations: [], results: [entry] }] };
  const outsideSpec = { ...selectedSpec, file: 'smoke/outside.ts',
    tests: [{ projectName: pair.project, annotations: [nativeOnly], results: [outside] }] };
  const report = { suites: [{ specs: [selectedSpec, outsideSpec] }] } as unknown as JSONReport;
  expect(collectPhaseAttemptFacts(envelope, report, [pair], runtime)).toMatchObject([
    { processes: [], processReason: 'duplicate-attempt', source: { status: 'unknown' } },
  ]);
  expect(outsideSpec.tests[0].annotations).toEqual([]);
  expect([entry, outside].map(item => [item.status, item.annotations])).toEqual([['failed', []], ['failed', []]]);

  for (const malformed of [{ image: 'unrelated/image' }, { build: undefined }, { build: 'firefox-1555' }, { engineVersion: '65.0' }]) {
    const rows = read([{ ...observation, processes: [{ ...worker, ...malformed }] }]);
    expect(rows[0]).toMatchObject({ processes: [], processReason: 'annotation-invalid' });
  }
  const branded = { ordinal: 1, role: 'worker', status: 'verified', actualBrowser: 'chrome', engine: 'chromium', channel: 'chrome',
    launchPid: 100, browserPid: 100, image: 'Google Chrome', engineVersion: '158.0.1', browserVersion: '158.0.1',
    product: 'Google Chrome', versionSource: 'bundle' } as const;
  const chrome = { ...observation, key: { ...key, project: 'chrome' }, processes: [branded] };
  expect(read([chrome], 1, key.testId, 'chrome')[0].processes).toEqual([branded]);
  for (const malformed of [{ image: 'chrome' }, { browserVersion: '158.0.2' }, { versionSource: 'package' }, { build: 'chromium-1248' }]) {
    const rows = read([{ ...chrome, processes: [{ ...branded, ...malformed }] }], 1, key.testId, 'chrome');
    expect(rows[0]).toMatchObject({ processes: [], processReason: 'annotation-invalid' });
  }
  const invalidDate = 'Mon, 30 Nov 2026 00:00:00 GMT (/synthetic/unsafe-date)';
  expect(read([{ ...observation, observedAt: invalidDate }])[0]).toMatchObject({ observedAt: null, processReason: 'annotation-invalid' });
  expect(read([], 1, 'bad-id (/synthetic/unsafe-id)')).toEqual([]);
});
