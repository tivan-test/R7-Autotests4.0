import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifactHashes, publishSaved } from '../runner/publish-run';
import { buildRunResult, type RunResult } from '../runner/run-result';
import { browserCheckbox, classifyPair, readSavedResult, type AttemptV2 } from '../runner/saved-run-result';
import { journalUrl } from '../runner/juxt-run';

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

test('direct publisher leaves v2 receipt and create claim untouched without calling Juxt', async () => {
  await savedFixture(await blockedResult(), async dir => {
    const calls: string[] = [];
    const rpc = async () => { calls.push('rpc'); throw Error('publisher client reached'); };
    const guard = async () => { calls.push('guard'); };
    const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
    writeFileSync(join(dir, 'publication.json'), 'prior receipt');
    writeFileSync(join(dir, 'juxt-create.pending'), 'prior create claim');
    await expect(publishSaved(dir, client, guard)).rejects.toThrow(/v2/);
    expect(calls).toEqual([]);
    expect(readFileSync(join(dir, 'publication.json'), 'utf8')).toBe('prior receipt');
    expect(readFileSync(join(dir, 'juxt-create.pending'), 'utf8')).toBe('prior create claim');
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
      async checkRegistry() { writes.push('schema'); },
      async record() { writes.push('record'); return 'confirmed' as const; },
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
