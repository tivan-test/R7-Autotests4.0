import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifactHashes, expectedReportBodies, journalBody, publishSaved, readPublishableArchive, savedPairCurrentProblem } from '../runner/publish-run';
import { buildRunResult, saveRunResult, type RunResult } from '../runner/run-result';
import { browserCheckbox, classifyPair, readSavedResult, type AttemptV2 } from '../runner/saved-run-result';
import { journalUrl } from '../runner/juxt-run';
import { webPcTests } from '../catalog/entries';

const operationId = 'c0d0d24e-3246-4d35-9b1d-bfc2219f87d2';
const start = '2026-11-30T10:00:00.000Z';
const productFile = 'smoke/SM-0001-chats-section.spec.ts';
const setupFile = 'setup/SM-0000-login.setup.ts';
const rowId = '1c2d44b9-7ddf-4e55-b443-38b71bdea1ae';

function archivedResult(): RunResult {
  return {
    operationId, finished: true, docId: 0, journal: '', published: false, codeRevision: null,
    startedAt: start, finishedAt: start, stand: null, setupId: 'SM-0000', browsers: ['chromium', 'webkit'],
    expected: ['chromium', 'webkit'].map(project => ({ id: 'SM-0001', file: productFile, project })),
    expectedProductIds: ['SM-0001'], executedProductIds: ['SM-0001'], exitCode: 0, playwrightExitCode: 0,
    signal: null, outcome: 'passed', diagnostics: [], registry: { uncheckedIds: [] }, unmatchedTests: [],
    tests: { 'SM-0001': Object.fromEntries(['chromium', 'webkit'].map(project => [project, {
      role: 'product', file: productFile, title: 'SM-0001 Fixture', status: 'passed',
      passed: true, flaky: false, retryCount: 0, ms: 10, step: '', error: '', shots: [], registryRowId: rowId,
      attempts: [{ number: 1, status: 'passed', startTime: start, ms: 10, step: '', error: '', cleanupErrors: [], artifacts: [] }],
    }])) },
  };
}

async function savedFixture<T>(payload: object, check: (dir: string) => Promise<T>) {
  const root = mkdtempSync(join(tmpdir(), 'r7-saved-result-'));
  const dir = join(root, 'run_' + operationId);
  mkdirSync(dir);
  writeFileSync(join(dir, 'result.json'), JSON.stringify(payload, null, 2) + '\n');
  writeFileSync(join(dir, 'report.md'), '# Original fixture\n');
  try { return await check(dir); }
  finally { rmSync(root, { recursive: true, force: true }); }
}

async function blockedResult() {
  const { result } = await buildRunResult({
    plan: { setupId: 'SM-0000', setupFile, setupProjects: ['setup-firefox'], browsers: ['firefox'],
      expected: [{ id: 'SM-0001', file: productFile, project: 'firefox' }], expectedProductIds: ['SM-0001'] },
    runDir: tmpdir(), operationId, startedAt: new Date(start), finished: false, stand: null,
    playwrightExitCode: null, signal: null, diagnostics: [], failures: [],
    blocked: new Map([['SM-0000:setup-firefox', 'Browser unavailable'], ['SM-0001:firefox', 'Browser unavailable']]),
  });
  return result;
}

test('the saved result retains the product and setup pairs blocked before the first phase', async () => {
  const result = await blockedResult();
  expect(result).toMatchObject({
    schemaVersion: 2, published: false, expectedSetup: [{ id: 'SM-0000', file: setupFile, project: 'setup-firefox' }],
    expected: [{ id: 'SM-0001', file: productFile, project: 'firefox' }],
    tests: { 'SM-0000': { 'setup-firefox': { status: 'blocked' } }, 'SM-0001': { firefox: { status: 'blocked' } } },
  });
});

test('saved engine targets are bound to the exact project plan and appear in reports', async () => {
  const engineTargets = { version: 1 as const, targets: ['firefox' as const] };
  const existing = await blockedResult();
  const plan = { ...existing, setupFile, setupProjects: ['setup-firefox'], engineTargets };
  const { result } = await buildRunResult({
    plan, runDir: tmpdir(), operationId, startedAt: new Date(start), finished: false, stand: null,
    enginePlanSha256: 'e'.repeat(64), playwrightExitCode: null, signal: null, diagnostics: [], failures: [],
  });
  await savedFixture(result, async dir => {
    saveRunResult(dir, result);
    const saved = readSavedResult(readFileSync(join(dir, 'result.json')));
    expect(saved.result).toHaveProperty('engineTargets', engineTargets);
    expect(readFileSync(join(dir, 'report.md'), 'utf8')).toContain('Цели реестра — Firefox → Firefox.');
    expect(readFileSync(join(dir, 'report.html'), 'utf8')).toContain('Движки Playwright по плану — Firefox.');
    expect(journalBody(result)).toContain('Цели реестра — Firefox → Firefox.');
  });
  const reject = (payload: object) => expect(() => readSavedResult(Buffer.from(JSON.stringify(payload)))).toThrow();
  for (const invalid of [
    null, { version: 2, targets: ['firefox'] }, { version: 1, targets: [] },
    { version: 1, targets: ['firefox', 'firefox'] }, { version: 1, targets: ['webkit'] },
    { version: 1, targets: ['firefox', 'chrome'] }, { version: 1, targets: ['safari'] },
    { version: 1, targets: ['firefox'], projects: ['firefox'] },
  ]) reject({ ...result, engineTargets: invalid });
  reject({ ...archivedResult(), engineTargets });
  reject({ ...result, experimental: true });
});

test('a saved engine archive refuses a target change that leaves the engine plan unchanged', async () => {
  const result = await blockedResult();
  result.browsers = ['chromium'];
  result.expected[0].project = 'chromium';
  result.expectedSetup[0].project = 'setup-chromium';
  result.tests['SM-0000'] = { 'setup-chromium': { ...result.tests['SM-0000']['setup-firefox'], requestedBrowser: 'chromium' } };
  result.tests['SM-0001'] = { chromium: { ...result.tests['SM-0001'].firefox, requestedBrowser: 'chromium' } };
  const engineTargets = { version: 1 as const, targets: ['chrome' as const] };
  const plan = JSON.stringify({ operationId, startedAt: result.startedAt, codeRevision: result.codeRevision, setupId: result.setupId,
    setupFile, setupProjects: ['setup-chromium'], browsers: ['chromium'], expected: result.expected, engineTargets });
  const bound = { ...result, engineTargets, enginePlanSha256: createHash('sha256').update(plan).digest('hex') };
  await savedFixture(bound, async dir => {
    expect(() => readPublishableArchive(dir)).toThrow(/plan\.json/);
    writeFileSync(join(dir, 'plan.json'), plan);
    const archive = readPublishableArchive(dir);
    expect(archive.publication.pairs?.map(pair => pair.browser)).toEqual(['chrome']);
    const { engineTargets: _targets, enginePlanSha256: _planSha, ...downgraded } = bound;
    writeFileSync(join(dir, 'result.json'), JSON.stringify(downgraded));
    expect(() => readPublishableArchive(dir)).toThrow(/plan\.json/);
    const edited = { ...bound, engineTargets: { version: 1, targets: ['chrome', 'edge'] } };
    writeFileSync(join(dir, 'result.json'), JSON.stringify(edited));
    expect(() => readPublishableArchive(dir)).toThrow(/plan\.json/);
    writeFileSync(join(dir, 'result.json'), JSON.stringify(bound));
    writeFileSync(join(dir, 'plan.json'), plan + '\n');
    expect(() => readPublishableArchive(dir)).toThrow(/plan\.json/);
  });
});

test('direct publisher refuses an unsupported result before its client or guard', async () => {
  await savedFixture({ ...archivedResult(), schemaVersion: 3 }, async dir => {
    const calls: string[] = [];
    const rpc = async () => { calls.push('rpc'); throw Error('publisher client reached'); };
    const guard = async () => { calls.push('guard'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    await expect(publishSaved(dir, client, guard)).rejects.toThrow(/верс/i);
    expect(calls).toEqual([]);
    expect(readdirSync(dir).sort()).toEqual(['report.md', 'result.json']);
  });
});

test('direct publisher refuses an invalid v2 receipt without touching the client or claim', async () => {
  await savedFixture(await blockedResult(), async dir => {
    const calls: string[] = [];
    const rpc = async () => { calls.push('rpc'); throw Error('publisher client reached'); };
    const guard = async () => { calls.push('guard'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    writeFileSync(join(dir, 'publication.json'), 'prior receipt');
    writeFileSync(join(dir, 'juxt-create.pending'), 'prior create claim');
    await expect(publishSaved(dir, client, guard)).rejects.toThrow(/publication\.json/);
    expect(calls).toEqual([]);
    expect(readFileSync(join(dir, 'publication.json'), 'utf8')).toBe('prior receipt');
    expect(readFileSync(join(dir, 'juxt-create.pending'), 'utf8')).toBe('prior create claim');
  });
});

test('standalone v2 journals blocked planned pairs once and leaves both raw files intact', async () => {
  await savedFixture(await blockedResult(), async dir => {
    let created = 0;
    let body: string | undefined;
    const fail = async () => { throw Error('A blocked pair reached the registry'); };
    const client = {
      async findReport(_name: string, _operationId: string, expected?: readonly string[]) {
        if (body && !expected?.includes(body)) throw Error('Wrong journal content');
        return body ? 81 : undefined;
      },
      async createReport(_name: string, text: string) { created++; body = text; return 81; },
      checkRegistry: fail, completeReportImages: fail, record: fail,
    };
    const original = artifactHashes(dir);
    const first = await publishSaved(dir, client);
    const replay = await publishSaved(dir, client);
    expect(first).toMatchObject({ url: journalUrl(81), confirmed: 0 });
    expect(replay).toEqual(first);
    expect(created).toBe(1);
    expect(body).toContain('Продуктовые пары');
    expect(body).toContain('Подготовка');
    expect(body).toContain('Browser unavailable');
    expect(body).not.toContain('до поддержки формата v2');
    expect(artifactHashes(dir)).toEqual(original);
    expect(JSON.parse(readFileSync(join(dir, 'publication.json'), 'utf8')))
      .toMatchObject({ schemaVersion: 2, operationId, ...original, docId: 81, published: true });
  });
});

test('the historical writer blocks nested v2 data even after the top-level markers are removed', async () => {
  const { schemaVersion: _version, environment: _runtime, expectedSetup: _setup, publicationState: _publication, ...mixed } =
    await blockedResult();
  for (const payload of [mixed, { ...mixed, schemaVersion: 1 }]) await savedFixture(payload, async dir => {
    let calls = 0;
    const rpc = async () => { calls++; throw Error('publisher client reached'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    await expect(publishSaved(dir, client, rpc)).rejects.toThrow(/повреждён/i);
    expect(calls).toBe(0);
    expect(readdirSync(dir).sort()).toEqual(['report.md', 'result.json']);
  });
  const legacy = archivedResult();
  Object.assign(legacy.tests['SM-0001'].chromium.attempts[0], { evidence: null });
  expect(() => readSavedResult(Buffer.from(JSON.stringify(legacy)))).toThrow(/повреждён/i);
});

test('replaying an archive creates one historical document without changing registry results', async () => {
  await savedFixture(archivedResult(), async dir => {
    let created = 0;
    let journal: string | undefined;
    const writes: string[] = [];
    const files = ['result.json', 'report.md'].map(name => readFileSync(join(dir, name)));
    const client = {
      async findReport() { return journal ? 81 : undefined; },
      async createReport(_name: string, body: string) { created++; journal = body; return 81; },
      async completeReportImages() { throw Error('no fixture PNG'); },
      async checkRegistry() { writes.push('schema'); throw Error('Unexpected schema access'); },
      async record() { writes.push('record'); throw Error('Unexpected registry write'); },
    };
    const guard = async () => { writes.push('guard'); };
    await publishSaved(dir, client);
    await publishSaved(dir, client, guard);
    expect(created).toBe(1);
    expect(journal).toContain(operationId);
    expect(writes).toEqual([]);
    expect(['result.json', 'report.md'].map(name => readFileSync(join(dir, name)))).toEqual(files);
  });
});

test('reader retains both historical versions and the exact source bytes', () => {
  for (const result of [archivedResult(), { schemaVersion: 1 as const, ...archivedResult() }]) {
    const raw = Buffer.from('   ' + JSON.stringify(result, null, 3) + '\n');
    const saved = readSavedResult(raw);
    expect(saved.kind).toBe('legacy');
    expect(saved.result).toEqual(result);
    expect(Object.keys(saved.result)).toEqual(Object.keys(result));
    expect(saved.rawBytes).toEqual(raw);
  }
});

test('reader refuses malformed saved payloads before converting them to evidence', () => {
  const legacy = archivedResult();
  for (const version of [3, '1', '2', null, false]) {
    expect(() => readSavedResult(Buffer.from(JSON.stringify({ ...legacy, schemaVersion: version })))).toThrow(/верс/i);
  }
  const invalid = [
    { ...legacy, operationId: '/other/run' },
    { ...legacy, experimental: false }, { ...legacy, startedAt: '2026-02-31T12:00:00.000Z' },
    { ...legacy, expected: [...legacy.expected, legacy.expected[0]] },
    { ...legacy, expectedSetup: [] },
    { ...legacy, tests: JSON.parse('{"__proto__":{}}') },
  ];
  for (const ms of [-1, '10', null]) {
    const damaged = archivedResult();
    Object.assign(damaged.tests['SM-0001'].chromium.attempts[0], { ms });
    invalid.push(damaged);
  }
  for (const result of invalid) {
    expect(() => readSavedResult(Buffer.from(JSON.stringify(result)))).toThrow(/повреждён/i);
  }
});

test('legacy replay preserves a prior receipt with archived registry outcomes byte for byte', async () => {
  await savedFixture({ schemaVersion: 1, ...archivedResult() }, async dir => {
    const receipt = Buffer.from(` ${JSON.stringify({
      operationId, ...artifactHashes(dir), docId: 81, journal: journalUrl(81), published: false,
      confirmedIds: ['SM-0001'], newer: ['SM-0002'], superseded: ['RG-0004'], deferred: { 'SM-0003': 'prior conflict' },
    }, null, 3)}\n`);
    writeFileSync(join(dir, 'publication.json'), receipt);
    const fail = async () => { throw Error('unexpected writer'); };
    const response = await publishSaved(dir, {
      async findReport() { return 81; }, checkRegistry: fail, createReport: fail, completeReportImages: fail, record: fail,
    }, fail);
    expect(response).toMatchObject({ historical: true, confirmed: 0 });
    expect(readFileSync(join(dir, 'publication.json'))).toEqual(receipt);
    expect(createHash('sha256').update(readFileSync(join(dir, 'result.json'))).digest('hex')).toBe(artifactHashes(dir).resultSha256);
  });
});

// These in-memory classifier inputs exercise the truth table only. The actual
// Runner still has unknown loaded source and an unconfirmed revision after A2.
const classifierSource = 'a'.repeat(64), classifierRevision = 'b'.repeat(40);
function classifierAttempt(status: AttemptV2['status'] = 'passed', retry = 0): AttemptV2 {
  const workerIndex = retry;
  const phase = 'products-0001', testId = 'a'.repeat(20) + '-' + 'b'.repeat(20);
  return {
    number: retry + 1, status, startTime: start, ms: 10, step: '', error: '', artifacts: [], cleanupErrors: [],
    phase, workerIndex, retry, testId,
    evidence: {
      key: { operationId, phase, project: 'chrome', testId, workerIndex, retry },
      caseId: 'SM-0001', file: productFile, requestedBrowser: 'chrome', observedAt: start,
      runtime: { runtime: 'docker', os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64', daemonArch: 'x64',
        emulation: false, playwrightVersion: '1.64.1' },
      processes: [{ status: 'verified', ordinal: 1, role: 'worker', actualBrowser: 'chrome',
        browserVersion: '124.0', engineVersion: '124.0', engine: 'chromium', channel: 'chrome', product: 'Google Chrome',
        image: 'chrome', versionSource: 'package', browserPid: 20 + retry, launchPid: 20 + retry }],
      source: { status: 'verified', expectedSha256: classifierSource, observedSha256: classifierSource },
      revision: { candidate: classifierRevision, confirmed: classifierRevision },
    },
  };
}

// Deliberately hypothetical positive evidence to exercise the strict reader gate.
async function classifierResult(attempts = [classifierAttempt()]) {
  const result = await blockedResult();
  const evidence = attempts[0].evidence!;
  result.environment = structuredClone(evidence.runtime);
  result.codeRevision = evidence.revision.candidate;
  result.browsers = ['chrome'];
  result.expected[0].project = 'chrome';
  result.expectedSetup[0].project = 'setup-chrome';
  result.executedProductIds = ['SM-0001'];
  result.tests['SM-0000'] = { 'setup-chrome': { ...result.tests['SM-0000']['setup-firefox'], requestedBrowser: 'chrome' } };
  const pair = { ...result.tests['SM-0001'].firefox, requestedBrowser: 'chrome' as const,
    status: attempts.at(-1)!.status, attempts, ms: attempts.reduce((sum, attempt) => sum + attempt.ms, 0),
    retryCount: attempts.at(-1)!.retry, passed: attempts.at(-1)!.status === 'passed' };
  const classification = classifyPair(pair);
  result.tests['SM-0001'] = { chrome: { ...pair, flaky: classification.outcome === 'flaky', classification } };
  return result;
}

test('saved Docker engine attempts require one immutable image manifest', async () => {
  const result = await classifierResult([classifierAttempt('failed'), classifierAttempt('passed', 1)]);
  const pair = result.tests['SM-0001'].chrome;
  result.browsers = ['firefox'];
  result.engineTargets = { version: 1, targets: ['firefox'] };
  result.enginePlanSha256 = 'e'.repeat(64);
  result.expected[0].project = 'firefox';
  result.expectedSetup[0].project = 'setup-firefox';
  result.tests['SM-0000'] = { 'setup-firefox': { ...result.tests['SM-0000']['setup-chrome'], requestedBrowser: 'firefox' } };
  result.tests['SM-0001'] = { firefox: pair };
  pair.requestedBrowser = 'firefox';
  for (const [retry, attempt] of pair.attempts.entries()) {
    const evidence = attempt.evidence!;
    evidence.key.project = evidence.requestedBrowser = 'firefox';
    evidence.processes = [{ status: 'verified', ordinal: 1, role: 'worker', actualBrowser: 'firefox', engine: 'firefox',
      browserVersion: '148.0', engineVersion: '148.0', product: 'Playwright Firefox', image: 'firefox/firefox',
      build: 'firefox-1555', versionSource: 'protocol', browserPid: 20 + retry, launchPid: 20 + retry }];
  }
  pair.classification = classifyPair(pair);
  const read = (payload: object) => readSavedResult(Buffer.from(JSON.stringify(payload)), 'publication');
  expect(() => read(result)).toThrow('Повреждённый сохранённый результат');

  const rebased = JSON.parse(JSON.stringify(result));
  const attempts = rebased.tests['SM-0001'].firefox.attempts;
  for (const { evidence } of attempts) evidence.source = { status: 'verified', basis: 'immutable-docker-image',
    expectedSha256: classifierSource, imageSourceSha256: classifierSource, manifestSha256: 'c'.repeat(64) };
  const saved = read(rebased);
  expect(saved.kind).toBe('v2');
  await savedFixture(saved.result, async dir => {
    saveRunResult(dir, saved.result);
    for (const report of [journalBody(saved.result), readFileSync(join(dir, 'report.md'), 'utf8'),
      readFileSync(join(dir, 'report.html'), 'utf8')]) {
      expect(report).toContain('firefox 148.0 · Playwright Firefox');
      expect(report).toContain('Манифест образа Docker SHA-256 — ' + 'c'.repeat(64));
    }
  });
  const { engineTargets: _targets, enginePlanSha256: _planSha, ...legacyBinding } = rebased;
  expect(() => read(legacyBinding)).toThrow('Повреждённый сохранённый результат');
  attempts[1].evidence.source.manifestSha256 = 'd'.repeat(64);
  expect(() => read(rebased)).toThrow('Повреждённый сохранённый результат');
});

const nativeLaunchRef = '579c6e07-5aa4-4616-b17f-340f2e21e866';
const nativeCommit = 'b'.repeat(64);

async function nativeSavedFixture(sealed = true, attempts = [classifierAttempt()], commit = nativeCommit) {
  const result = await classifierResult(attempts);
  const runtime = { runtime: 'native' as const, os: 'darwin', arch: 'arm64', osVersion: '26.2',
    playwrightVersion: '1.64.1', daemonArch: null, emulation: null };
  result.environment = runtime;
  result.codeRevision = commit;
  const nativeExecution = {
    version: 1 as const, sealed, operationId, launchRef: nativeLaunchRef, platform: 'darwin' as const, arch: 'arm64' as const,
    bunVersion: '1.4.4', playwrightVersion: runtime.playwrightVersion,
    commit, tree: 'c'.repeat(commit.length), imageSha256: 'd'.repeat(64), projectManifestSha256: 'e'.repeat(64),
    depsManifestSha256: 'f'.repeat(64), bunSha256: '1'.repeat(64), lockSha256: '2'.repeat(64),
    inputs: [...result.expectedSetup, ...result.expected].map(pair => ({
      ...pair, file: 'tests/web-pc/' + pair.file, sourceSha256: classifierSource,
    })),
  };
  const pair = result.tests['SM-0001'].chrome;
  for (const attempt of pair.attempts) {
    const fact = attempt.evidence!;
    fact.runtime = runtime;
    Object.assign(fact.processes[0], { image: 'Google Chrome', versionSource: 'bundle' });
    Object.assign(fact, {
      source: sealed ? { status: 'verified', basis: 'immutable-native-image', expectedSha256: classifierSource,
        imageSourceSha256: classifierSource, launchRef: nativeLaunchRef } :
        { status: 'unknown', expectedSha256: classifierSource, reason: 'source-loader-unavailable' },
      revision: sealed ? { candidate: commit, confirmed: commit } :
        { candidate: commit, confirmed: null, reason: 'revision-unconfirmed' },
    });
  }
  pair.classification = sealed ? { ...pair.classification, evidenceApplicable: true } : classifyPair(pair);
  return { ...result, nativeExecution };
}

test('sealed native SHA-256 Git identity roundtrips as a strict first pass', async () => {
  const result = await nativeSavedFixture();
  const raw = Buffer.from(JSON.stringify(result));
  const saved = readSavedResult(raw, 'publication');
  expect(saved.kind).toBe('v2');
  expect(saved.rawBytes).toBe(raw);
  expect(saved.result.tests['SM-0001'].chrome).toMatchObject({
    classification: { outcome: 'passed', evidenceApplicable: true },
    attempts: [{ evidence: { source: { basis: 'immutable-native-image', imageSourceSha256: classifierSource } } }],
  });
  expect(journalBody(saved.result)).toContain('SHA-256 сценария — ' + classifierSource);
  expect(saved.kind === 'v2' && savedPairCurrentProblem(saved.result, 'SM-0001', 'chrome')).toMatch(/Редакция исполнения/);
  await savedFixture(result, async dir => {
    expect(readPublishableArchive(dir).publication.pairs).toMatchObject([
      { id: 'SM-0001', value: true, sourceSha256: classifierSource, revision: nativeCommit, state: 'deferred' },
    ]);
  });
});

for (const commit of [classifierRevision, nativeCommit]) {
  test(`native Git candidate length ${commit.length} survives lost host without evidence from the build alone`, async () => {
    const result = await nativeSavedFixture(false, undefined, commit);
    const raw = Buffer.from(JSON.stringify(result));
    const saved = readSavedResult(raw, 'publication');
    expect(saved.rawBytes).toBe(raw);
    expect(saved.result.tests['SM-0001'].chrome).toMatchObject({
      status: 'passed', classification: { outcome: 'passed', evidenceApplicable: false },
      attempts: [{ evidence: { source: { status: 'unknown' }, revision: { candidate: commit, confirmed: null } } }],
    });
  });
}

test('retained native first-pass and retry facts require a sealed coherent header and an unambiguous key', async () => {
  const valid = await nativeSavedFixture(true, [classifierAttempt('failed'), classifierAttempt('passed', 1)], classifierRevision);
  const bytes = Buffer.from(JSON.stringify(valid));
  const saved = readSavedResult(bytes, 'publication');
  const passedAfterRetry = saved.result.tests['SM-0001'].chrome;
  if (!('classification' in passedAfterRetry)) throw Error('Expected v2');
  expect(passedAfterRetry.classification).toMatchObject({ outcome: 'flaky', evidenceApplicable: true });
  expect(browserCheckbox(passedAfterRetry.classification.outcome, passedAfterRetry.classification.evidenceApplicable)).toBe(false);
  const unobserved = await nativeSavedFixture();
  const unobservedPair = unobserved.tests['SM-0001'].chrome;
  unobservedPair.attempts[0].evidence!.source = { status: 'unknown', reason: 'source-drift', expectedSha256: classifierSource };
  unobservedPair.classification = classifyPair(unobservedPair);
  expect(readSavedResult(Buffer.from(JSON.stringify(unobserved))).result.tests['SM-0001'].chrome).toMatchObject({
    classification: { evidenceApplicable: false, outcome: 'passed', reason: 'source-drift' },
    attempts: [{ evidence: { revision: { confirmed: nativeCommit } } }],
  });
  for (const damage of [
    (header: any) => { header.sealed = false; },
    (header: any) => { header.sealed = 'true'; },
    (header: any) => { header.operationId = nativeLaunchRef; },
    (header: any) => { header.tree = '5'.repeat(64); },
    (header: any) => { header.inputs.pop(); },
    (header: any) => { header.inputs[1].sourceSha256 = 'f'.repeat(64); },
    (header: any) => { header.inputs[1].file = '/external/product.ts'; },
    (header: any) => { header.bunSha256 = 'wrong digest'; },
    (header: any) => { header.playwrightVersion = '1.64.0'; },
    (_header: any, fact: any) => { fact.source.launchRef = operationId; },
    (_header: any, fact: any) => { fact.source.observedSha256 = classifierSource; },
    (_header: any, fact: any) => { fact.source.imageSourceSha256 = 'f'.repeat(64); },
    (_header: any, fact: any) => { fact.source = classifierAttempt().evidence!.source; },
    (_header: any, fact: any) => { fact.key.retry = 2; },
  ]) {
    const invalid = structuredClone(valid);
    damage(invalid.nativeExecution, invalid.tests['SM-0001'].chrome.attempts[0].evidence);
    expect(() => readSavedResult(Buffer.from(JSON.stringify(invalid)), 'publication')).toThrow(/повреждён/i);
  }
  const unsealed = { ...valid, nativeExecution: { ...valid.nativeExecution, sealed: false } };
  await savedFixture(unsealed, async dir => {
    const calls: string[] = [];
    const rpc = async () => { calls.push('rpc'); throw Error('unexpected client'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    await expect(publishSaved(dir, client, rpc)).rejects.toThrow(/повреждён/i);
    expect(calls).toEqual([]);
  });
  const { nativeExecution, ...unbound } = valid;
  expect(() => readSavedResult(Buffer.from(JSON.stringify(unbound)))).toThrow(/повреждён/i);
  const mixedLegacy = { ...archivedResult(), nativeExecution };
  expect(() => readSavedResult(Buffer.from(JSON.stringify(mixedLegacy)))).toThrow(/повреждён/i);
  const direct = await classifierResult();
  direct.codeRevision = nativeCommit;
  direct.tests['SM-0001'].chrome.attempts[0].evidence!.revision = { candidate: nativeCommit, confirmed: nativeCommit };
  expect(() => readSavedResult(Buffer.from(JSON.stringify(direct)))).toThrow(/повреждён/i);

  for (const damage of ['retry-copy', 'native-outside', 'unknown-first-worker'] as const) {
    const invalid = structuredClone(valid);
    const pair = invalid.tests['SM-0001'].chrome;
    if (damage === 'unknown-first-worker') {
      pair.attempts[0].evidence!.processes = [];
      pair.attempts[0].evidence!.observedAt = null;
      pair.attempts[0].evidence!.processReason = 'observation-missing';
      pair.classification = classifyPair(pair);
      const read = readSavedResult(Buffer.from(JSON.stringify(invalid)));
      expect(read.result.tests['SM-0001'].chrome).toMatchObject({
        classification: { outcome: 'flaky', evidenceApplicable: false },
        attempts: [{ evidence: { source: { status: 'verified' } } }, {}],
      });
      continue;
    }
    const duplicate = { ...structuredClone(pair), outsidePlan: true as const };
    if (damage === 'retry-copy') {
      const first = pair.attempts[0].evidence!;
      first.observedAt = null;
      first.processes = [];
      first.processReason = 'duplicate-attempt';
      pair.classification = classifyPair(pair);
      for (const attempt of duplicate.attempts) {
        attempt.evidence = null;
        attempt.evidenceMissing = 'duplicate-attempt-key';
      }
    }
    duplicate.classification = classifyPair(duplicate);
    invalid.unmatchedTests.push({ id: 'SM-0001', project: 'chrome', test: duplicate });
    expect(() => readSavedResult(Buffer.from(JSON.stringify(invalid)))).toThrow(/повреждён/i);
  }
});

test('native positive evidence rejects a same-phase unmatched test record with a different testId', async () => {
  const valid = await nativeSavedFixture();
  const pair = valid.tests['SM-0001'].chrome;
  const unmatched = { ...structuredClone(pair), outsidePlan: true as const };
  unmatched.attempts[0].testId = 'c'.repeat(20) + '-' + 'd'.repeat(20);
  unmatched.attempts[0].evidence = null;
  unmatched.attempts[0].evidenceMissing = 'phase-correlation-unavailable';
  unmatched.classification = classifyPair(unmatched);
  valid.unmatchedTests.push({ id: 'SM-0001', project: 'chrome', test: unmatched });

  const otherPhase = structuredClone(valid);
  otherPhase.unmatchedTests[0].test.attempts[0].phase = 'products-0002';
  const otherPhaseBytes = Buffer.from(JSON.stringify(otherPhase));
  const saved = readSavedResult(otherPhaseBytes, 'publication');
  expect(saved.rawBytes).toBe(otherPhaseBytes);
  expect(saved.result.tests['SM-0001'].chrome).toMatchObject({
    classification: { outcome: 'passed', evidenceApplicable: true },
  });

  expect(() => readSavedResult(Buffer.from(JSON.stringify(valid)), 'publication')).toThrow(/повреждён/i);
  await savedFixture(valid, async dir => {
    const calls: string[] = [];
    const rpc = async () => { calls.push('rpc'); throw Error('unexpected client'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    await expect(publishSaved(dir, client, rpc)).rejects.toThrow(/повреждён/i);
    expect(calls).toEqual([]);
  });
});

test('native positive evidence rejects the explicit duplicate marker on a single retained attempt', async () => {
  const result = await nativeSavedFixture();
  const pair = result.tests['SM-0001'].chrome;
  const fact = pair.attempts[0].evidence!;
  fact.processes = [];
  fact.observedAt = null;
  fact.processReason = 'observation-missing';
  pair.classification = classifyPair(pair);
  expect(readSavedResult(Buffer.from(JSON.stringify(result)), 'publication').result.tests['SM-0001'].chrome).toMatchObject({
    classification: { outcome: 'passed', evidenceApplicable: false, reason: 'observation-missing' },
    attempts: [{ evidence: { source: { status: 'verified' }, revision: { confirmed: nativeCommit } } }],
  });

  fact.processReason = 'duplicate-attempt';
  pair.classification = classifyPair(pair);
  expect(() => readSavedResult(Buffer.from(JSON.stringify(result)), 'publication')).toThrow(/повреждён/i);
  await savedFixture(result, async dir => {
    const calls: string[] = [];
    const rpc = async () => { calls.push('rpc'); throw Error('unexpected client'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    await expect(publishSaved(dir, client, rpc)).rejects.toThrow(/повреждён/i);
    expect(calls).toEqual([]);
  });
  fact.source = { status: 'unknown', reason: 'source-drift', expectedSha256: classifierSource };
  pair.classification = classifyPair(pair);
  expect(() => readSavedResult(Buffer.from(JSON.stringify(result)), 'publication')).toThrow(/повреждён/i);
});

for (const source of ['direct', 'source-loader-unavailable', 'source-drift'] as const) {
  test(`headerless v2 Darwin uppercase 40-hex revision keeps historical classification with ${source}`, async () => {
    const result = await classifierResult();
    const pair = result.tests['SM-0001'].chrome;
    const fact = pair.attempts[0].evidence!;
    const revision = classifierRevision.toUpperCase();
    result.environment = { ...fact.runtime, runtime: 'native', os: 'darwin', arch: 'arm64', osVersion: '26.2',
      daemonArch: null, emulation: null };
    result.codeRevision = revision;
    fact.runtime = result.environment;
    fact.revision = { candidate: revision, confirmed: revision };
    Object.assign(fact.processes[0], { image: 'Google Chrome', versionSource: 'bundle' });
    if (source !== 'direct') fact.source = { status: 'unknown', reason: source, expectedSha256: classifierSource };
    pair.classification = { ...pair.classification, evidenceApplicable: source === 'direct',
      ...(source !== 'direct' && { reason: source }) };
    const bytes = Buffer.from(JSON.stringify(result));
    const retained = readSavedResult(bytes, 'publication');
    expect(retained.rawBytes).toBe(bytes);
    expect(retained.result.tests['SM-0001'].chrome).toMatchObject({ classification: pair.classification });
    expect(classifyPair(pair)).toEqual(pair.classification);
  });
}

test('v2 journal selects only real numbered PNG bytes belonging to the failed attempt phase', async () => {
  const attempt = classifierAttempt('failed');
  attempt.artifacts = ['phases/products-0001/attachments/1-1-1.png', 'phases/products-0002/attachments/1-1-2.png',
    'phases/products-0001/attachments/1-1-3.png', 'phases/products-0001/attachments/1-1-4.png',
    'phases/products-0001/attachments/1-2-1.png'];
  attempt.cleanupErrors = ['Fixture cleanup failed'];
  const result = await classifierResult([attempt]);
  result.tests['SM-0001'].chrome.shots = attempt.artifacts;
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/cWQAAAAASUVORK5CYII=';
  await savedFixture(result, async dir => {
    const [valid, foreign, symlink, invalid, retry] = attempt.artifacts.map(file => join(dir, file));
    for (const phase of ['products-0001','products-0002']) mkdirSync(join(dir,'phases',phase,'attachments'),{recursive:true});
    writeFileSync(valid, Buffer.from(png,'base64'));
    writeFileSync(foreign, Buffer.from(png,'base64'));
    symlinkSync(valid, symlink);
    writeFileSync(invalid, 'non-PNG');
    writeFileSync(retry, Buffer.from(png,'base64'));
    const bodies = expectedReportBodies(dir, result, true);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].match(/data:image\/png;base64,/g)).toHaveLength(1);
    expect(bodies[0]).toContain(png);
    expect(bodies[0]).toContain('Fixture cleanup failed');
    expect(bodies[0]).toContain('Скриншоты в локальном HTML-отчёте: 4.');
  });
});

test('v2 journal attributes each flat or phased PNG to its own retry', async () => {
  const first = classifierAttempt('failed'), retry = classifierAttempt('failed',1);
  const phased = 'phases/products-0001/attachments/1-1-1.png';
  const otherRetry = 'attachments/1-99-9.png';
  const ownFlat = 'attachments/1-2-2.png';
  first.artifacts = [phased, otherRetry];
  retry.artifacts = [phased, ownFlat];
  const result = await classifierResult([first, retry]);
  result.tests['SM-0001'].chrome.shots = [...first.artifacts, ...retry.artifacts];
  const onePixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/cWQAAAAASUVORK5CYII=', 'base64');
  await savedFixture(result, async dir => {
    mkdirSync(join(dir,'phases/products-0001/attachments'),{recursive:true});
    mkdirSync(join(dir,'attachments'));
    writeFileSync(join(dir, phased), onePixel);
    writeFileSync(join(dir, ownFlat), onePixel);
    writeFileSync(join(dir, otherRetry), Buffer.concat([onePixel, Buffer.of(1)]));
    const [journal] = expectedReportBodies(dir, result, true);
    expect(journal.match(/data:image\/png;base64,/g)).toHaveLength(1);
    expect(journal.match(/Повтор снимка №1/g)).toHaveLength(1);
    expect(journal).toContain('Скриншоты в локальном HTML-отчёте: 2.');
  });
});

test('an original six-column v2 receipt replays read-only against its published journal', async () => {
  const result = await classifierResult();
  result.tests['SM-0001'].chrome.registryRowId = rowId;
  const chrome = 'h9fp9cgh4vemwic8ta0', edge = 'or803vmrspmwic9023', firefox = 'l80kuax8h4nmwic99l4';
  const date = 'bs7lyrjmz0mmw9tpbvj', status = 'qa94f4huiq8mw9toztj';
  const columns = { chrome, edge, firefox, yandex: 'yy3148d64krmwica4ul', webkit: 'old-webkit', chromium: 'old-chromium' };
  const docId = 81;
  await savedFixture(result, async dir => {
    const { publication } = readPublishableArchive(dir);
    const fact = publication.pairs![0];
    const beforeValues = Object.fromEntries([...Object.values(columns), date, status].map(id => [id, null]));
    const receipt = { ...publication, columns, docId, journal: journalUrl(docId), published: true,
      pairs: [{ ...fact, columnId: chrome, state: 'confirmed' as const, reason: 'Archived registry write' }],
      writes: [{ before: { id: fact.id, uuid: rowId, values: beforeValues }, after: { [chrome]: true }, confirmed: true }],
    };
    const receiptPath = join(dir, 'publication.json');
    const original = JSON.stringify(receipt);
    writeFileSync(receiptPath, original);
    expect(readPublishableArchive(dir).publication).toEqual(receipt);

    const fail = async () => { throw Error('A read-only receipt attempted a mutation or a registry call'); };
    const client = {
      async findReport(_name: string, operation: string, bodies?: readonly string[]) {
        expect(operation).toEqual(result.operationId);
        expect(bodies).toContain(journalBody(result));
        return docId;
      },
      checkRegistry: fail, createReport: fail, completeReportImages: fail, record: fail,
    };
    expect(await publishSaved(dir, client, fail)).toMatchObject({ url: journalUrl(docId), historical: true, confirmed: 0 });
    expect(readFileSync(receiptPath, 'utf8')).toEqual(original);
    writeFileSync(receiptPath, JSON.stringify({ ...receipt, columns: { ...columns, webkit: 'zbh9mbaoyskmwic9xhn' } }));
    expect(() => readPublishableArchive(dir)).toThrow('publication.json');
  });
});

test('a pinned first-pass archive patches Chrome and replays without a second write', async () => {
  const entry = webPcTests.find(test => test.id === 'SM-0001')!;
  const setupEntry = webPcTests.find(test => test.id === 'SM-0000')!;
  const result = await classifierResult();
  const pair = result.tests['SM-0001'].chrome;
  pair.registryRowId = entry.registryRowId;
  pair.attempts[0].evidence!.source = { status: 'verified', observedSha256: entry.sourceSha256, expectedSha256: entry.sourceSha256 };
  pair.classification = classifyPair(pair);
  result.registry = { snapshot: 'fixture', exportedAt: '2026-11-29T10:00:00.000Z', uncheckedIds: [] };
  await savedFixture(result, async dir => {
    mkdirSync(join(dir, 'fixture'));
    const script = join(dir, 'mock-publication.ts');
    const browserEvidence = new URL('../runner/browser-evidence.ts', import.meta.url).pathname;
    const backup = new URL('../runner/backup.ts', import.meta.url).pathname;
    const module = new URL('../runner/publish-run.ts', import.meta.url).pathname;
    const juxt = new URL('../runner/juxt-run.ts', import.meta.url).pathname;
    writeFileSync(script, `
      import { mock } from 'bun:test';
      import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
      import { createHash, randomUUID } from 'node:crypto';
      import { dirname, join } from 'node:path';
      let yandexCatalog = null;
      const fs = {...await import('node:fs')};
      mock.module('node:fs', () => ({ ...fs, readFileSync(path, ...args) {
        if (yandexCatalog && typeof path === 'string' && path.endsWith('/catalog/yandex-compatibility.json'))
          return JSON.stringify(yandexCatalog);
        return fs.readFileSync(path, ...args);
      }}));
      const evidencePath = ${JSON.stringify(browserEvidence)};
      const evidence = { ...await import(evidencePath) };
      mock.module(evidencePath, () => ({ ...evidence, phaseCodeRevision: () => ${JSON.stringify(classifierRevision)} }));
      const backupPath = ${JSON.stringify(backup)};
      const backup = { ...await import(backupPath) };
      const id = 'fy4l1j3kzmmw9tn5l8', at = 'bs7lyrjmz0mmw9tpbvj', status = 'qa94f4huiq8mw9toztj';
      const browserColumns = [['Chrome','h9fp9cgh4vemwic8ta0'],['Edge','or803vmrspmwic9023'],['Firefox','l80kuax8h4nmwic99l4'],
        ['Safari','zbh9mbaoyskmwic9xhn'],['Yandex','yy3148d64krmwica4ul']];
      const columns = [{ id, name:'ID', type:'text' },{ id:at,name:'Последняя проверка',type:'datetime' },
        { id:status,name:'Фактический прогон',type:'select',options:['Работает','Упал'] },
        { id:'mo5gkvrwgsgmw9tq2sj',name:'Git code',type:'url' },
        ...browserColumns.map(([name,id])=>({name,id,type:'boolean'}))];
      const row = { id: ${JSON.stringify(entry.registryRowId)}, data: { [id]:'SM-0001',[at]:null,[status]:null,
        ...Object.fromEntries(browserColumns.map(([,id])=>[id,null])) } };
      const snapshot = { documentId:3282, exportedAt:'2026-11-29T10:00:00.000Z', schema:{columns},rows:[structuredClone(row)] };
      mock.module(backupPath, () => ({...backup, SNAPSHOT_ROOT:${JSON.stringify(dir)}, readVerifiedPair: async () => ({input:{exportedAt:snapshot.exportedAt},webPc:snapshot}) }));
      const dockerPath = ${JSON.stringify(new URL('../runner/docker-execution.ts', import.meta.url).pathname)};
      const docker = {...await import(dockerPath)};
      let dockerManifest;
      mock.module(dockerPath, () => ({ ...docker, readDockerExecution: () => dockerManifest
        ? {commit:${JSON.stringify(classifierRevision)},manifestSha256:dockerManifest} : undefined }));
      const { publishSaved, journalBody, readPublishableArchive } = await import(${JSON.stringify(module)});
      const { RunJuxt, journalUrl } = await import(${JSON.stringify(juxt)});
      const { classifyPair } = await import(${JSON.stringify(new URL('../runner/saved-run-result.ts', import.meta.url).pathname)});
      const directory = ${JSON.stringify(dir)};
      let runParent = dirname(directory);
      function isolateArchives() {
        runParent = join(dirname(directory), 'fixture-' + randomUUID());
        mkdirSync(runParent);
      }
      class TestJuxt extends RunJuxt {
        patches = [];
        docs = [];
        losePatch = false;
        ignorePatch = false;
        editJournalOnPatch = false;
        watchReport;
        checkSchema;
        async findReport(name, operation, ...args) {
          this.watchReport?.(operation);
          return super.findReport(name, operation, ...args);
        }
        async requestTool(tool,args) {
          if (tool === 'doc_tree') return {nodes:this.docs};
          if (tool === 'doc_get_content') return this.docs.find(d=>d.id===args.documentId);
          if (tool === 'doc_upsert') {
            const {journalDocumentMarkdown} = await import(${JSON.stringify(new URL('../runner/journal-document.ts', import.meta.url).pathname)});
            const id = 81 + this.docs.length;
            this.docs.push({ id,parentId:3300,type:'document',name:args.name,markdown:journalDocumentMarkdown(args.body) });
            return {documentId:id};
          }
          if (tool === 'datatable_get_schema') {
            this.checkSchema?.();
            return {documentId:3282,columns};
          }
          if (tool === 'datatable_get_rows') return {documentId:3282,offset:0,limit:args.limit,hasMore:false,rows:[structuredClone(row)]};
          if (tool === 'datatable_update_row') {
            this.patches.push(args.data);
            if (!this.ignorePatch) Object.assign(row.data,args.data);
            if (this.editJournalOnPatch) this.docs.at(-1).markdown += '\\nForeign journal edit';
            if (this.losePatch) { this.losePatch = false; throw Error('fixture lost PATCH response'); }
            return {ok:true};
          }
          throw Error(tool);
        }
      }
      const client=new TestJuxt('fixture');
      const first=await publishSaved(directory,client);
      const replay=await publishSaved(directory,client);
      const initial = {first,replay,patches:client.patches.slice(),docs:client.docs.length,
        receipt:JSON.parse(readFileSync(directory+'/publication.json','utf8'))};
      const source = JSON.parse(readFileSync(join(directory, 'result.json'), 'utf8'));
      const firefoxWorker = {status:'verified',ordinal:1,role:'worker',actualBrowser:'firefox',
        browserVersion:'148.0',engineVersion:'148.0',engine:'firefox',product:'Playwright Firefox',image:'firefox/firefox',
        build:'firefox-1555',versionSource:'protocol',browserPid:20,launchPid:20};
      const webkitWorker = {status:'verified',ordinal:1,role:'worker',actualBrowser:'webkit',
        browserVersion:'27.2',engineVersion:'27.2',engine:'webkit',product:'Playwright WebKit',
        image:'minibrowser-wpe/bin/MiniBrowser',build:'webkit-2370',versionSource:'playwright-build',browserPid:21,launchPid:20};
      const edgeWorker = {status:'verified',ordinal:1,role:'worker',actualBrowser:'edge', browserVersion:'124.0',
        engineVersion:'124.0',engine:'chromium',product:'Microsoft Edge',image:'msedge',channel:'msedge',
        versionSource:'package',browserPid:30,launchPid:30};
      function addBrowser(run, pair, browser, status, process, offset=0) {
        const peer = structuredClone(pair);
        const attempt = peer.attempts[0];
        attempt.phase = attempt.evidence.key.phase = 'products-000' + (run.browsers.length + 1);
        attempt.evidence.key.project = attempt.evidence.requestedBrowser = peer.requestedBrowser = browser;
        attempt.evidence.processes = [process];
        attempt.status = peer.status = status;
        attempt.startTime = attempt.evidence.observedAt = new Date(Date.parse(attempt.startTime) + offset).toISOString();
        peer.passed = status === 'passed';
        peer.classification = classifyPair(peer);
        run.browsers.push(browser);
        run.expected.push({...run.expected[0],project:browser});
        run.expectedSetup.push({...run.expectedSetup[0],project:'setup-'+browser});
        run.tests['SM-0000']['setup-'+browser]={...run.tests['SM-0000']['setup-chrome'],requestedBrowser:browser};
        run.tests['SM-0001'][browser]=peer;
        return peer;
      }
      function another(browser, milliseconds, status, configure=()=>{}) {
        const run = structuredClone(source);
        run.operationId = randomUUID();
        const target = run.tests['SM-0001'].chrome;
        const attempt = target.attempts[0];
        const start = new Date(Date.parse(run.startedAt) + milliseconds).toISOString();
        Object.assign(attempt, {startTime:start,status});
        Object.assign(attempt.evidence, {requestedBrowser:browser, observedAt:start});
        Object.assign(attempt.evidence.key, {operationId:run.operationId,project:browser});
        if (browser === 'firefox') attempt.evidence.processes = [firefoxWorker];
        Object.assign(target, {requestedBrowser:browser,status,passed:status==='passed'});
        target.classification=classifyPair(target);
        run.browsers=[browser];
        run.expected[0].project=browser;
        run.expectedSetup[0].project='setup-'+browser;
        run.tests['SM-0000']={[run.expectedSetup[0].project]:{...run.tests['SM-0000']['setup-chrome'],requestedBrowser:browser}};
        run.tests['SM-0001']={[browser]:target};
        configure(run, target, attempt);
        const path=join(runParent,'run_'+run.operationId);
        mkdirSync(path);
        if (run.engineTargets) {
          const plan = JSON.stringify({ operationId:run.operationId, startedAt:run.startedAt, codeRevision:run.codeRevision,
            setupId:run.setupId, setupFile:run.expectedSetup[0].file, setupProjects:run.expectedSetup.map(pair => pair.project),
            browsers:run.browsers, expected:run.expected, engineTargets:run.engineTargets });
          writeFileSync(join(path,'plan.json'), plan);
          run.enginePlanSha256 = createHash('sha256').update(plan).digest('hex');
        }
        writeFileSync(join(path,'result.json'),JSON.stringify(run));
        writeFileSync(join(path,'report.md'),'Fixture raw report');
        return path;
      }
      const secondPath=another('firefox',100,'passed');
      const second=await publishSaved(secondPath,client);
      const partialPath=another('chrome',50,'failed');
      const partial=await publishSaved(partialPath,client);
      const newer=await publishSaved(directory,client);
      const equal=await publishSaved(another('chrome',50,'passed'),client);
      const lostPath=another('chrome',200,'passed');
      client.losePatch=true;
      const lost=await publishSaved(lostPath,client);
      const recovered=await publishSaved(lostPath,client);
      row.data['h9fp9cgh4vemwic8ta0']=false;
      const foreign=await publishSaved(lostPath,client);
      const illegal=JSON.parse(readFileSync(join(lostPath,'publication.json'),'utf8'));
      illegal.writes[0].after['fixture-webkit']=true;
      writeFileSync(join(lostPath,'publication.json'),JSON.stringify(illegal));
      let bindingError='';
      try { await publishSaved(lostPath,client); }
      catch(error) { bindingError=error.message; }
      const chronology = {second,partial,newer,equal,lost,recovered,foreign,
        patches:client.patches.slice(),row:structuredClone(row.data),bindingError};
      isolateArchives();
      const next = new TestJuxt('fixture');
      Object.assign(row.data,snapshot.rows[0].data,{ 'zbh9mbaoyskmwic9xhn':true, 'mo5gkvrwgsgmw9tq2sj':'fixture old Git link' });
      const mixed = await publishSaved(another('chrome',220,'passed',(run,pair,attempt)=>{
        const yandex = structuredClone(pair);
        const extra = yandex.attempts[0];
        extra.phase = extra.evidence.key.phase = 'products-0002';
        extra.evidence.key.project = extra.evidence.requestedBrowser = yandex.requestedBrowser = 'yandex';
        const worker={status:'verified',ordinal:1,role:'worker',actualBrowser:'yandex',browserVersion:'26.11.1.1112',engineVersion:'26.11.0.0',
          engine:'chromium',product:'Yandex Browser',image:'yandex_browser',versionSource:'package',browserPid:30,launchPid:30};
        extra.evidence.processes = [worker,{...worker,ordinal:2,role:'native-picker',browserPid:31,launchPid:31}];
        extra.yandexCompatibility = [{os:'linux',osVersion:'ubuntu 24.04',arch:'x64',playwrightVersion:'1.64.1',browserVersion:'26.11.1.1112'}];
        yandex.classification = classifyPair(yandex);
        run.browsers.push('yandex');
        run.expected.push({...run.expected[0],project:'yandex'});
        run.expectedSetup.push({...run.expectedSetup[0],project:'setup-yandex'});
        run.tests['SM-0000']['setup-yandex']={...run.tests['SM-0000']['setup-chrome'],requestedBrowser:'yandex'};
        run.tests['SM-0001'].yandex=yandex;
      }),next);
      const drift=await publishSaved(another('chrome',230,'passed',(_run,_pair,attempt)=>{
        attempt.evidence.source.expectedSha256=attempt.evidence.source.observedSha256='f'.repeat(64);
      }),next);
      const previousProduct = structuredClone(row.data);
      Object.assign(row, { id:${JSON.stringify(setupEntry.registryRowId)}, data: {...snapshot.rows[0].data, [id]:'SM-0000'} });
      snapshot.rows.push(structuredClone(row));
      const setup=await publishSaved(another('chrome',240,'passed',(run,pair,attempt)=>{
        const file=${JSON.stringify(setupFile)};
        const sha=${JSON.stringify(setupEntry.sourceSha256)};
        pair.role='setup';pair.file=file;pair.registryRowId=row.id;
        attempt.evidence.caseId='SM-0000';attempt.evidence.file=file;
        attempt.phase=attempt.evidence.key.phase=attempt.evidence.key.project='setup-chrome';
        attempt.evidence.source.expectedSha256=attempt.evidence.source.observedSha256=sha;
        run.expected=[];run.expectedProductIds=[];run.executedProductIds=[];
        run.tests={'SM-0000':{'setup-chrome':pair}};
      }),next);
      isolateArchives();
      const failures = new TestJuxt('fixture');
      Object.assign(row, structuredClone(snapshot.rows[0]));
      const editedPath = another('chrome',250,'passed');
      failures.editJournalOnPatch = true;
      let documentError='';
      try { await publishSaved(editedPath,failures); }
      catch(error) { documentError=error.message; }
      const pendingDocument = JSON.parse(readFileSync(join(editedPath,'publication.json'),'utf8'));
      failures.docs[0].markdown = failures.docs[0].markdown.replace('\\nForeign journal edit','');
      const restoredDocument = await publishSaved(editedPath, failures);
      failures.editJournalOnPatch = false;
      failures.ignorePatch = true;
      const wrongPath=another('chrome',260,'failed');
      const wrongRow=await publishSaved(wrongPath,failures);
      const stillWrong=await publishSaved(wrongPath,failures);

      isolateArchives();
      const simultaneous = new TestJuxt('fixture');
      Object.assign(row, structuredClone(snapshot.rows[0]));
      const simultaneousPath = another('chrome',300,'passed',(run,pair)=>{
        const firefox = structuredClone(pair);
        const attempt = firefox.attempts[0];
        attempt.phase = attempt.evidence.key.phase = 'products-0002';
        attempt.evidence.key.project = attempt.evidence.requestedBrowser = firefox.requestedBrowser = 'firefox';
        attempt.evidence.processes = [firefoxWorker];
        attempt.status = firefox.status = 'failed';
        firefox.passed = false;
        firefox.classification = classifyPair(firefox);
        run.browsers.push('firefox');
        run.expected.push({...run.expected[0],project:'firefox'});
        run.expectedSetup.push({...run.expectedSetup[0],project:'setup-firefox'});
        run.tests['SM-0000']['setup-firefox']={...run.tests['SM-0000']['setup-chrome'],requestedBrowser:'firefox'};
        run.tests['SM-0001'].firefox=firefox;
      });
      const simultaneousResult = await publishSaved(simultaneousPath, simultaneous);
      const simultaneousReplay = await publishSaved(simultaneousPath, simultaneous);
      const olderChrome = await publishSaved(another('chrome',290,'failed'), simultaneous);
      const olderEdge = await publishSaved(another('edge',290,'passed',(_run,pair,attempt)=>{
        attempt.evidence.processes = [{status:'verified',ordinal:1,role:'worker',actualBrowser:'edge', browserVersion:'124.0',
          engineVersion:'124.0',engine:'chromium',product:'Microsoft Edge',image:'msedge',channel:'msedge',
          versionSource:'package',browserPid:30,launchPid:30}];
        pair.classification = classifyPair(pair);
      }), simultaneous);
      const simultaneousEvidence = { result:simultaneousResult,replay:simultaneousReplay,olderChrome,olderEdge,
        patches:simultaneous.patches,date:row.data[at],status:row.data[status] };
      const newTransport = () => {
        isolateArchives();
        Object.assign(row, structuredClone(snapshot.rows[0]));
        return new TestJuxt('fixture');
      };
      const operationOf = path => path.slice(-36);
      const chromeColumn = 'h9fp9cgh4vemwic8ta0', edgeColumn = 'or803vmrspmwic9023';
      const journalOf = (transport, path) => transport.docs.find(doc => doc.markdown.includes('Operation ID: ' + operationOf(path)));

      const lostHistory = newTransport();
      await publishSaved(another('chrome',0,'passed'), lostHistory);
      const newestHistory = another('chrome',200,'passed');
      await publishSaved(newestHistory, lostHistory);
      await publishSaved(another('firefox',300,'passed'), lostHistory);
      const editedJournal = journalOf(lostHistory, newestHistory);
      const priorText = editedJournal.markdown;
      editedJournal.markdown += '\\nForeign journal edit';
      const olderFailurePath = another('chrome',150,'failed');
      const priorWriteCount = lostHistory.patches.length;
      const blockedFailure = await publishSaved(olderFailurePath, lostHistory);
      const failureDuring = { state:blockedFailure.pairs[0].state, mark:row.data[chromeColumn],
        writes:lostHistory.patches.length-priorWriteCount };
      editedJournal.markdown = priorText;
      const failureRecovery = await publishSaved(olderFailurePath, lostHistory);

      row.data[chromeColumn] = true;
      const syntheticReceiptPath = another('chrome',250,'passed');
      const noOp = await publishSaved(syntheticReceiptPath, lostHistory);
      const file = join(syntheticReceiptPath, 'publication.json');
      const emptyReceipt = JSON.parse(readFileSync(file, 'utf8'));
      const before = await lostHistory.inspectResult({id:'SM-0001',uuid:row.id}, emptyReceipt.columns);
      before.values[chromeColumn] = true;
      emptyReceipt.writes = [{before,after:{[chromeColumn]:true},confirmed:true}];
      emptyReceipt.pairs[0].state = 'confirmed';
      writeFileSync(file, JSON.stringify(emptyReceipt));
      let invalidError = '', cliError = '', invalidCalls = 0, tokenReads = 0;
      lostHistory.watchReport = () => { invalidCalls++; };
      try { await publishSaved(syntheticReceiptPath, lostHistory); } catch(error) { invalidError=error.message; }
      lostHistory.watchReport = undefined;

      const finalEdit = newTransport();
      const oldFinalPath = another('chrome',0,'passed');
      await publishSaved(oldFinalPath, finalEdit);
      await publishSaved(another('chrome',200,'passed'), finalEdit);
      let finalReads = 0;
      finalEdit.watchReport = operation => {
        if (operation === operationOf(oldFinalPath) && ++finalReads === 3) row.data[chromeColumn] = false;
      };
      const final = await publishSaved(oldFinalPath, finalEdit);
      const finalState = { state:final.pairs[0].state, unresolved:Object.keys(final.deferred).length,
        mark:row.data[chromeColumn], writes:finalEdit.patches.length };

      snapshot.rows[0].data[chromeColumn] = false;
      const lostBlankHistory = newTransport();
      const blankDonor = another('chrome',300,'failed',(run,pair)=>addBrowser(run,pair,'firefox','passed',firefoxWorker));
      await publishSaved(blankDonor, lostBlankHistory);
      const blankJournal = journalOf(lostBlankHistory, blankDonor);
      const blankText = blankJournal.markdown;
      blankJournal.markdown += '\\nForeign journal edit';
      const olderPassPath = another('chrome',290,'passed');
      const blockedPass = await publishSaved(olderPassPath, lostBlankHistory);
      const blockedEdge = await publishSaved(another('edge',290,'passed',(_run,pair,attempt)=>{
        attempt.evidence.processes = [edgeWorker];
        pair.classification = classifyPair(pair);
      }), lostBlankHistory);
      const blankDuring = { state:blockedPass.pairs[0].state, mark:row.data[chromeColumn], date:row.data[at],
        status:row.data[status], edges:blockedEdge.pairs[0].state, writes:lostBlankHistory.patches.slice(1) };
      blankJournal.markdown = blankText;
      const blankRecovery = await publishSaved(olderPassPath, lostBlankHistory);
      snapshot.rows[0].data[chromeColumn] = null;

      const own = newTransport();
      const ownPath = another('chrome',300,'passed',(run,pair)=>{
        addBrowser(run,pair,'firefox','failed',firefoxWorker);
        addBrowser(run,pair,'edge','passed',edgeWorker,-10);
      });
      row.data[edgeColumn] = false;
      const ownFirst = await publishSaved(ownPath, own);
      row.data[edgeColumn] = null;
      const ownRetry = await publishSaved(ownPath, own);
      const ownEvidence = { first:ownFirst.pairs.map(item=>item.state), replay:ownRetry.pairs.map(item=>item.state),
        writes:own.patches, date:row.data[at], status:row.data[status] };

      const late = newTransport();
      const compatibility = {os:'linux',osVersion:'ubuntu 24.04',arch:'x64',playwrightVersion:'1.64.1',browserVersion:'26.11.1.1112'};
      yandexCatalog = [{status:'compatible',...compatibility,evidence:['fixture local allowance']}];
      let schemaCalls = 0;
      late.checkSchema = () => { if (++schemaCalls === 2) yandexCatalog=[]; };
      const lateResult = await publishSaved(another('chrome',350,'passed',(run,pair)=>{
        const process = {status:'verified',ordinal:1,role:'worker',actualBrowser:'yandex',browserVersion:compatibility.browserVersion,
          engineVersion:'26.11.0.0',engine:'chromium',product:'Yandex Browser',image:'yandex_browser',
          versionSource:'package',browserPid:30,launchPid:30};
        const yandex = addBrowser(run,pair,'yandex','failed',process,20);
        yandex.attempts[0].yandexCompatibility = [compatibility];
        yandex.classification = classifyPair(yandex);
      }),late);
      const lateEvidence = { pairs:lateResult.pairs.map(item=>item.state), writes:late.patches };

      const fresh = newTransport();
      await publishSaved(another('chrome',0,'passed'), fresh);
      const unavailable = another('chrome',200,'passed');
      await publishSaved(unavailable, fresh);
      journalOf(fresh, unavailable).markdown += '\\nForeign journal edit';
      const older = await publishSaved(another('chrome',150,'failed'), fresh);
      const olderEvidence = {state:older.pairs[0].state,mark:row.data[chromeColumn],writes:fresh.patches.length};
      const freshArchive = () => another('chrome',400,'failed', run => {
        run.startedAt='2026-11-30T10:00:00.350Z';
        run.registry.exportedAt=snapshot.exportedAt;
      });
      row.updatedAt='2026-11-30T10:00:00.210Z';
      snapshot.rows[0]=structuredClone(row);
      snapshot.exportedAt='2026-11-30T10:00:00.210Z';
      const equalSnapshot = await publishSaved(freshArchive(), fresh);
      row.updatedAt='2026-11-30T10:00:00.215Z';
      snapshot.exportedAt='2026-11-30T10:00:00.300Z';
      const staleRow = await publishSaved(freshArchive(), fresh);
      snapshot.rows[0]=structuredClone(row);
      const updated = await publishSaved(freshArchive(), fresh);
      const freshEvidence = {older:olderEvidence, equal:equalSnapshot.pairs[0].state, stale:staleRow.pairs[0].state,
        updated:updated.pairs[0].state, patch:fresh.patches.slice(2), mark:row.data[chromeColumn]};

      isolateArchives();
      const engines = new TestJuxt('fixture');
      const engineChrome = 'h9fp9cgh4vemwic8ta0', engineEdge = 'or803vmrspmwic9023', engineYandex = 'yy3148d64krmwica4ul';
      const engineFirefox = 'l80kuax8h4nmwic99l4', engineSafari = 'zbh9mbaoyskmwic9xhn';
      delete row.updatedAt;
      Object.assign(row.data, {[id]:'SM-0001',[at]:null,[status]:null,
        [engineChrome]:true,[engineEdge]:true,[engineYandex]:true,[engineFirefox]:true,[engineSafari]:true});
      snapshot.rows[0] = structuredClone(row);
      snapshot.exportedAt = '2026-11-29T10:00:00.000Z';
      const engineRun = (offset, status, targets, extra = () => {}) => another('chromium',offset,status,(run,pair,attempt) => {
        if (targets) {
          run.engineTargets = {version:1, targets};
          const { expectedSha256 } = attempt.evidence.source;
          attempt.evidence.source = {status:'verified', basis:'immutable-docker-image', expectedSha256,
            imageSourceSha256:expectedSha256, manifestSha256:'c'.repeat(64)};
        }
        if (status === 'skipped') run.executedProductIds = [];
        run.registry.exportedAt = snapshot.exportedAt;
        attempt.evidence.processes = [{status:'verified',ordinal:1,role:'worker',actualBrowser:'chromium',
          browserVersion:'149.0.0.0',engineVersion:'149.0.0.0',engine:'chromium',product:'Playwright Chromium Headless Shell',
          image:'chrome-headless-shell-linux64/chrome-headless-shell',build:'chromium_headless_shell-1248',
          versionSource:'protocol',browserPid:20,launchPid:20}];
        extra(pair, attempt);
        pair.classification = classifyPair(pair);
      });
      const retired = new TestJuxt('fixture');
      const oldWebKit = await publishSaved(another('webkit',380,'failed',(run,pair,attempt) => {
        attempt.evidence.processes = [webkitWorker];
        pair.classification = classifyPair(pair);
      }),retired);
      const oldWebKitEvidence = { pairs:oldWebKit.pairs, patches:retired.patches, value:row.data[engineSafari] };

      process.env.R7_RUNNER_RUNTIME = 'docker';
      dockerManifest = 'd'.repeat(64);
      const diagnostic = await publishSaved(engineRun(400,'passed'),engines);
      const enginePath = engineRun(500,'failed',['edge','yandex']);
      const otherImage = await publishSaved(enginePath,engines);
      dockerManifest = 'c'.repeat(64);
      const engineFailed = await publishSaved(enginePath,engines);
      const engineReplay = await publishSaved(enginePath,engines);
      const engineArchive = JSON.parse(readFileSync(join(enginePath,'result.json'),'utf8'));
      const engineNewer = await publishSaved(engineRun(450,'passed',['edge']),engines);
      const engineFlaky = await publishSaved(engineRun(600,'passed',['chrome'],(pair, attempt) => {
        const failed = structuredClone(attempt);
        failed.status = 'failed';
        attempt.number = 2;
        attempt.retry = attempt.evidence.key.retry = 1;
        attempt.workerIndex = attempt.evidence.key.workerIndex = 1;
        pair.attempts = [failed, attempt];
        pair.ms = 20;
        pair.retryCount = 1;
        pair.flaky = true;
      }),engines);
      const engineSkipped = await publishSaved(engineRun(700,'skipped',['chrome']),engines);
      const beforeSafari = structuredClone(row.data);
      const safariPath = another('webkit',800,'failed',(run,pair,attempt) => {
        run.engineTargets = {version:1, targets:['safari']};
        run.registry.exportedAt = snapshot.exportedAt;
        const { expectedSha256 } = attempt.evidence.source;
        attempt.evidence.source = {status:'verified', basis:'immutable-docker-image', expectedSha256,
          imageSourceSha256:expectedSha256, manifestSha256:'c'.repeat(64)};
        attempt.evidence.processes = [webkitWorker];
        pair.classification = classifyPair(pair);
      });
      const safari = await publishSaved(safariPath,engines);
      delete process.env.R7_RUNNER_RUNTIME;
      const engineEvidence = {
        otherImage: otherImage.pairs, diagnostic: diagnostic.pairs, failed: engineFailed.pairs, replay: engineReplay.pairs, newer: engineNewer.pairs,
        flaky: engineFlaky.pairs, skipped: engineSkipped.pairs, patches:engines.patches, beforeSafari, safari:safari.pairs,
        row:structuredClone(row.data),
        process:engineArchive.tests['SM-0001'].chromium.attempts[0].evidence.processes[0].actualBrowser,
        requested:engineArchive.tests['SM-0001'].chromium.requestedBrowser,
      };

      isolateArchives();
      const mixedHistoryClient = new TestJuxt('fixture');
      Object.assign(row.data, {[id]:'SM-0001',[at]:null,[status]:null,
        [engineChrome]:true,[engineEdge]:true,[engineYandex]:true,[engineFirefox]:true,[engineSafari]:true});
      snapshot.rows[0] = structuredClone(row);
      snapshot.rows[0].data[at] = '2026-11-29T09:00:00.000Z';
      const historicPath = another('chrome',950,'passed',(run,pair) => addBrowser(run,pair,'webkit','passed',webkitWorker,50));
      const historic = readPublishableArchive(historicPath);
      const oldColumns = { chrome:engineChrome, edge:engineEdge, firefox:engineFirefox, yandex:engineYandex,
        webkit:'retired-webkit', chromium:'retired-chromium' };
      const historicalDocId = await mixedHistoryClient.createReport('30.11.2026 13:00', journalBody(historic.result));
      const oldPairs = historic.publication.pairs.map(fact => ({ ...fact, columnId:oldColumns[fact.browser],
        state:'confirmed', reason:'Original confirmed receipt' }));
      writeFileSync(join(historicPath,'publication.json'), JSON.stringify({ ...historic.publication, columns:oldColumns,
        docId:historicalDocId, journal:journalUrl(historicalDocId), published:true, pairs:oldPairs,
        writes:[{ before:{ id:'SM-0001',uuid:row.id,values:Object.fromEntries([...Object.values(oldColumns),at,status].map(key=>[key,null])) },
          after:{ [engineChrome]:true,[oldColumns.webkit]:true }, confirmed:true }] }));
      process.env.R7_RUNNER_RUNTIME = 'docker';
      const historicChrome = await publishSaved(engineRun(900,'failed',['chrome']),mixedHistoryClient);
      const protectedSafari = await publishSaved(another('webkit',920,'failed',(run,pair,attempt) => {
        run.engineTargets = {version:1, targets:['safari']};
        run.registry.exportedAt = snapshot.exportedAt;
        const { expectedSha256 } = attempt.evidence.source;
        attempt.evidence.source = {status:'verified', basis:'immutable-docker-image', expectedSha256,
          imageSourceSha256:expectedSha256, manifestSha256:'c'.repeat(64)};
        attempt.evidence.processes = [webkitWorker];
        pair.classification = classifyPair(pair);
      }),mixedHistoryClient);
      const mixedHistory = { chrome:historicChrome.pairs, safari:protectedSafari.pairs, patches:mixedHistoryClient.patches };
      delete process.env.R7_RUNNER_RUNTIME;

      const envPath = ${JSON.stringify(new URL('../runner/env.ts', import.meta.url).pathname)};
      const env = {...await import(envPath)};
      mock.module(envPath, () => ({ ...env, RUN_RUNS:dirname(syntheticReceiptPath), loadNativeJuxtToken() {
        tokenReads++; throw Error('Fixture token access');
      }}));
      const { main } = await import(${JSON.stringify(new URL('../runner/run.ts', import.meta.url).pathname)});
      try { await main(['--resume-publication',operationOf(syntheticReceiptPath)]); }
      catch(error) { cliError=error.message; }
      const review = {failureDuring, failureRecovery:failureRecovery.pairs[0].state, blankDuring,
        blankRecovery:blankRecovery.pairs[0].state, noOp:noOp.pairs[0].state, invalidError, invalidCalls, tokenReads, cliError,
        finalState, ownEvidence, lateEvidence, freshEvidence };
      console.log(JSON.stringify({...initial, chronology, mixed, drift, previousProduct, setup, nextPatches:next.patches,
        documentError,pendingDocument,restoredDocument,wrongRow,stillWrong,failedPatches:failures.patches,simultaneousEvidence,review,engineEvidence,oldWebKitEvidence,mixedHistory}));
    `);
    const hashes = artifactHashes(dir);
    const proc = Bun.spawnSync([process.execPath, '--no-env-file', script], {
      env: { PATH: process.env.PATH, R7_NO_DOTENV: '1', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' },
    });
    expect(proc.exitCode, proc.stderr.toString()).toBe(0);
    const observed = JSON.parse(proc.stdout.toString().trim().split('\n').at(-1)!);
    expect(observed.patches).toEqual([{ h9fp9cgh4vemwic8ta0: true, bs7lyrjmz0mmw9tpbvj: '2026-11-30T10:00:00.010Z', qa94f4huiq8mw9toztj: 'Работает' }]);
    expect(observed.first).toMatchObject({ confirmed: 1 });
    expect(observed.replay).toEqual(observed.first);
    expect(observed.docs).toBe(1);
    expect(observed.receipt).toMatchObject({ schemaVersion: 2, ...hashes, pairs: [{
      id: 'SM-0001', uuid: entry.registryRowId, browser: 'chrome', state: 'confirmed', value: true,
    }] });
    const { chronology } = observed;
    expect(chronology.second.confirmed).toBe(1);
    expect(chronology.partial.pairs[0]).toMatchObject({ state: 'confirmed', value: false, outcome: 'failed' });
    expect(chronology.newer.pairs[0].state).toBe('newer');
    expect(chronology.equal.pairs[0].state).toBe('conflict');
    expect(chronology.lost.pairs[0].state).toBe('deferred');
    expect(chronology.recovered.pairs[0].state).toBe('confirmed');
    expect(chronology.foreign.pairs[0].state).toBe('conflict');
    expect(chronology.patches).toHaveLength(4);
    expect(chronology.patches[1]).toEqual({ l80kuax8h4nmwic99l4: true,
      bs7lyrjmz0mmw9tpbvj: '2026-11-30T10:00:00.110Z', qa94f4huiq8mw9toztj: 'Работает' });
    expect(chronology.patches[2]).toEqual({ h9fp9cgh4vemwic8ta0: false });
    expect(chronology.row.l80kuax8h4nmwic99l4).toBe(true);
    expect(chronology.row.h9fp9cgh4vemwic8ta0).toBe(false);
    expect(chronology.bindingError).toContain('publication.json');
    expect(observed.mixed.pairs).toMatchObject([
      { browser:'chrome',state:'confirmed' }, { browser:'yandex',state:'deferred',reason:expect.stringMatching(/каталог Яндекса/) },
    ]);
    expect(observed.drift.pairs[0]).toMatchObject({ state:'deferred',reason:expect.stringMatching(/байты/) });
    expect(observed.previousProduct).toMatchObject({ zbh9mbaoyskmwic9xhn:true, mo5gkvrwgsgmw9tq2sj:'fixture old Git link' });
    expect(observed.setup.pairs).toMatchObject([{ id:'SM-0000',role:'setup',browser:'chrome',state:'confirmed' }]);
    expect(observed.nextPatches).toHaveLength(2);
    expect(observed.documentError).toContain('Изменилось содержимое журнала');
    expect(observed.pendingDocument).toMatchObject({ published:false, writes:[{confirmed:false}] });
    expect(observed.restoredDocument.confirmed).toBe(1);
    expect(observed.wrongRow.pairs[0]).toMatchObject({ state:'deferred',reason:expect.stringMatching(/при перечитывании/) });
    expect(observed.stillWrong.pairs[0].state).toBe('deferred');
    expect(observed.failedPatches).toHaveLength(2);
    const simultaneous = observed.simultaneousEvidence;
    expect(simultaneous.result.pairs).toMatchObject([
      { browser:'chrome',state:'confirmed',value:true,endedAt:'2026-11-30T10:00:00.310Z' },
      { browser:'firefox',state:'confirmed',value:false,endedAt:'2026-11-30T10:00:00.310Z' },
    ]);
    expect(simultaneous.replay).toEqual(simultaneous.result);
    expect(simultaneous.olderChrome.pairs[0].state).toBe('newer');
    expect(simultaneous.olderEdge.pairs[0].state).toBe('confirmed');
    expect(simultaneous.patches).toEqual([
      { h9fp9cgh4vemwic8ta0:true, l80kuax8h4nmwic99l4:false }, { or803vmrspmwic9023:true },
    ]);
    expect([simultaneous.date, simultaneous.status]).toEqual([null, null]);
    expect(observed.review).toMatchObject({
      failureDuring: { state:'deferred', mark:true, writes:0 }, failureRecovery:'newer',
      blankDuring: { state:'deferred', mark:false, date:null, status:null, edges:'confirmed', writes:[{or803vmrspmwic9023:true}] },
      blankRecovery:'newer', noOp:'deferred', invalidError:expect.stringMatching(/publication\.json/),
      invalidCalls:0, tokenReads:0, cliError:expect.stringMatching(/publication\.json/),
      finalState:{state:'conflict',unresolved:1,mark:false,writes:2},
      ownEvidence:{first:['confirmed','confirmed','conflict'],replay:['confirmed','confirmed','confirmed'],
        writes:[{h9fp9cgh4vemwic8ta0:true,l80kuax8h4nmwic99l4:false},{or803vmrspmwic9023:true}],date:null,status:null},
      lateEvidence:{pairs:['confirmed','deferred'],writes:[{h9fp9cgh4vemwic8ta0:true,
        bs7lyrjmz0mmw9tpbvj:'2026-11-30T10:00:00.360Z',qa94f4huiq8mw9toztj:'Работает'}]},
      freshEvidence:{older:{state:'deferred',mark:true,writes:2},equal:'deferred',stale:'deferred',updated:'confirmed',
        mark:false,patch:[{h9fp9cgh4vemwic8ta0:false,bs7lyrjmz0mmw9tpbvj:'2026-11-30T10:00:00.410Z',
          qa94f4huiq8mw9toztj:'Упал'}]},
    });
    expect(observed.oldWebKitEvidence).toMatchObject({
      patches: [], value: true,
      pairs: [{ browser: 'webkit', state: 'deferred', reason: expect.stringMatching(/архив.*WebKit|WebKit.*архив/i) }],
    });
    expect(observed.mixedHistory).toMatchObject({
      chrome: [{ browser:'chrome',state:'newer',columnId:'h9fp9cgh4vemwic8ta0' }],
      safari: [{ browser:'webkit',state:'confirmed',columnId:'zbh9mbaoyskmwic9xhn' }],
      patches: [{ zbh9mbaoyskmwic9xhn:false }],
    });
    const engines = observed.engineEvidence;
    expect(engines.diagnostic).toMatchObject([{ browser:'chromium',state:'deferred',reason:expect.stringMatching(/Диагностический/) }]);
    expect(engines.otherImage).toMatchObject([
      { browser:'edge',state:'deferred',reason:expect.stringMatching(/образ Docker/) },
      { browser:'yandex',state:'deferred',reason:expect.stringMatching(/образ Docker/) },
    ]);
    expect(engines.failed).toMatchObject([
      { browser:'edge',state:'confirmed',value:false,outcome:'failed' },
      { browser:'yandex',state:'confirmed',value:false,outcome:'failed' },
    ]);
    expect(engines.replay).toEqual(engines.failed);
    expect(engines.newer).toMatchObject([{ browser:'edge',state:'newer' }]);
    expect(engines.flaky).toMatchObject([{ browser:'chrome',state:'confirmed',value:false,outcome:'flaky' }]);
    expect(engines.skipped).toMatchObject([{ browser:'chrome',state:'deferred',outcome:'skipped' }]);
    expect(engines.skipped[0]).not.toHaveProperty('value');
    expect(engines.patches).toEqual([
      { or803vmrspmwic9023:false,yy3148d64krmwica4ul:false,bs7lyrjmz0mmw9tpbvj:'2026-11-30T10:00:00.510Z',qa94f4huiq8mw9toztj:'Упал' },
      { h9fp9cgh4vemwic8ta0:false,bs7lyrjmz0mmw9tpbvj:'2026-11-30T10:00:00.610Z',qa94f4huiq8mw9toztj:'Упал' },
      { zbh9mbaoyskmwic9xhn:false,bs7lyrjmz0mmw9tpbvj:'2026-11-30T10:00:00.810Z',qa94f4huiq8mw9toztj:'Упал' },
    ]);
    expect(engines.beforeSafari).toMatchObject({ l80kuax8h4nmwic99l4:true,zbh9mbaoyskmwic9xhn:true });
    expect(engines.safari).toMatchObject([{ browser:'webkit',state:'confirmed',value:false }]);
    expect(engines.row).toMatchObject({ l80kuax8h4nmwic99l4:true,zbh9mbaoyskmwic9xhn:false });
    expect([engines.process, engines.requested]).toEqual(['chromium', 'chromium']);
    expect(artifactHashes(dir)).toEqual(hashes);
  });
});

test('a repeated full attempt key in outside-plan diagnostics invalidates a strict pass', async () => {
  const result = await classifierResult();
  const pair = result.tests['SM-0001'].chrome;
  expect(pair.classification.evidenceApplicable).toBe(true);
  const duplicate = { ...structuredClone(pair), outsidePlan: true as const };
  duplicate.classification = classifyPair(duplicate);
  result.unmatchedTests.push({ id: 'SM-0001', project: 'chrome', test: duplicate });
  // An outside-plan copy with no fact still describes the same observed key.
  duplicate.attempts[0].evidence = null;
  duplicate.attempts[0].evidenceMissing = 'phase-correlation-unavailable';
  expect(() => readSavedResult(Buffer.from(JSON.stringify(result)))).toThrow(/повреждён/i);

  pair.attempts[0].evidence = null;
  pair.attempts[0].evidenceMissing = 'phase-correlation-unavailable';
  pair.classification = classifyPair(pair);
  const saved = readSavedResult(Buffer.from(JSON.stringify(result)));
  expect(saved.kind).toBe('v2');
  expect(saved.result.unmatchedTests).toHaveLength(1);
  expect(pair.classification.evidenceApplicable).toBe(false);
});

for (const mismatch of ['environment', 'candidate'] as const) {
  test(`reader rejects contradictory phase ${mismatch} while accepting an unconfirmed candidate`, async () => {
    const result = await classifierResult();
    expect(readSavedResult(Buffer.from(JSON.stringify(result))).kind).toBe('v2');
    const invalid = structuredClone(result);
    if (mismatch === 'environment') Object.assign(invalid.environment!, { runtime: 'native', os: 'darwin', arch: 'arm64' });
    else invalid.codeRevision = 'c'.repeat(40);
    expect(() => readSavedResult(Buffer.from(JSON.stringify(invalid)))).toThrow(/повреждён/i);

    const pair = result.tests['SM-0001'].chrome;
    pair.attempts[0].evidence!.revision = { candidate: classifierRevision, confirmed: null, reason: 'revision-dependencies-unverified' };
    pair.classification = classifyPair(pair);
    expect(readSavedResult(Buffer.from(JSON.stringify(result))).kind).toBe('v2');
    expect(pair.classification.evidenceApplicable).toBe(false);
  });
}

for (const changed of ['phase', 'testId'] as const) {
  test(`a retry with a different ${changed} keeps both observations without a flaky projection`, async () => {
    const attempts = [classifierAttempt('failed'), classifierAttempt('passed', 1)];
    const initial = await classifierResult(attempts);
    expect(initial.tests['SM-0001'].chrome.classification).toMatchObject({ outcome: 'flaky', evidenceApplicable: true });
    const value = changed === 'phase' ? 'products-0002' : 'c'.repeat(20) + '-' + 'd'.repeat(20);
    attempts[1][changed] = value;
    attempts[1].evidence!.key[changed] = value;
    const result = await classifierResult(attempts);
    const saved = readSavedResult(Buffer.from(JSON.stringify(result)));
    if (saved.kind !== 'v2') throw Error('Expected v2');
    const pair = saved.result.tests['SM-0001'].chrome;
    expect(pair.attempts.map(attempt => attempt.status)).toEqual(['failed', 'passed']);
    expect(pair.classification).toMatchObject({ outcome: 'not-run', evidenceApplicable: false });
    expect(browserCheckbox(pair.classification.outcome, pair.classification.evidenceApplicable)).toBeUndefined();
  });
}

test('classification separates a strict pass, a confirmed retry, and an incomplete retry history', () => {
  for (const [status, attempts, outcome, applicable, checkbox] of [
    ['passed', [classifierAttempt()], 'passed', true, true],
    ['passed', [classifierAttempt('failed'), classifierAttempt('passed', 1)], 'flaky', true, false],
    ['timedOut', [classifierAttempt('timedOut')], 'failed', true, false],
    ['passed', [classifierAttempt('passed', 1)], 'not-run', false, undefined],
    ['blocked', [], 'blocked', false, undefined], ['skipped', [], 'skipped', false, undefined],
    ['interrupted', [classifierAttempt('failed')], 'interrupted', false, undefined],
    ['missing', [], 'not-run', false, undefined],
  ] as const) {
    const verdict = classifyPair({ status, attempts });
    expect(verdict.outcome).toBe(outcome);
    expect(verdict.evidenceApplicable).toBe(applicable);
    expect(browserCheckbox(verdict.outcome, verdict.evidenceApplicable)).toBe(checkbox);
    if (attempts.length) expect(verdict.endedAt).toBe('2026-11-30T10:00:00.010Z');
  }
  const outside = classifyPair({ status: 'passed', attempts: [classifierAttempt()], outsidePlan: true });
  expect(outside).toMatchObject({ outcome: 'passed', evidenceApplicable: false });
});

test('unknown process, source and revision each independently preserve the outcome and prevent a checkbox', () => {
  for (const status of ['passed', 'failed'] as const) {
    for (const missing of ['process', 'source', 'revision'] as const) {
      const attempt = classifierAttempt(status);
      const fact = attempt.evidence!;
      if (missing === 'process') {
        fact.processes = [{ ordinal: 1, role: 'worker', status: 'unknown', reason: 'process-unconfirmed' }];
      } else if (missing === 'source') {
        fact.source = { status: 'unknown', expectedSha256: classifierSource, reason: 'source-loader-unavailable' };
      } else {
        fact.revision = { candidate: classifierRevision, confirmed: null, reason: 'revision-dependencies-unverified' };
      }
      const verdict = classifyPair({ status, attempts: [attempt] });
      expect(verdict).toMatchObject({ outcome: status, evidenceApplicable: false });
      expect(verdict.reason).toContain(missing);
      expect(browserCheckbox(verdict.outcome, verdict.evidenceApplicable)).toBeUndefined();
    }
  }
});

test('Yandex admission is based on the observed package tuple for every participating process', () => {
  const attempt = classifierAttempt();
  const fact = attempt.evidence!;
  fact.requestedBrowser = 'yandex';
  fact.key.project = 'yandex';
  const yandex = { status: 'verified', ordinal: 1, role: 'worker', actualBrowser: 'yandex',
    browserVersion: '26.11.1.1112', engineVersion: '26.11.0.0', engine: 'chromium', product: 'Yandex Browser',
    image: 'yandex_browser', versionSource: 'package', browserPid: 21, launchPid: 21 } as const;
  fact.processes = [yandex];
  const tuple = { os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64', playwrightVersion: '1.64.1',
    browserVersion: '26.11.1.1112' };
  const verdict = () => classifyPair({ status: 'passed', attempts: [attempt] });
  attempt.yandexCompatibility = [];
  expect(verdict()).toMatchObject({ outcome: 'passed', evidenceApplicable: false, reason: 'yandex-compatibility-unconfirmed' });
  attempt.yandexCompatibility = [{ ...tuple, osVersion: 'ubuntu 24.10' }];
  expect(verdict().evidenceApplicable).toBe(false);
  attempt.yandexCompatibility = [tuple];
  expect(verdict().evidenceApplicable).toBe(true);
  fact.processes.push({ ...yandex, role: 'native-picker', ordinal: 2, browserPid: 22, launchPid: 22,
    browserVersion: '26.11.1.1113' });
  expect(verdict().evidenceApplicable).toBe(false);
  attempt.yandexCompatibility.push({ ...tuple, browserVersion: '26.11.1.1113' });
  expect(verdict().evidenceApplicable).toBe(true);
  fact.processes[1] = { status: 'unknown', role: 'native-picker', ordinal: 2, reason: 'process-unconfirmed' };
  expect(verdict().evidenceApplicable).toBe(false);
});
