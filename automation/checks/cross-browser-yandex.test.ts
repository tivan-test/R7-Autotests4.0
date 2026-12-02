import { expect, spyOn, test } from 'bun:test';
import { chromium, devices } from '@playwright/test';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';
import config from '../../playwright.config';
import { prepareAccounts, verifyPreparedAccount } from '../runner/accounts';
import * as environment from '../runner/browser-environment';
import type { BrowserAvailability, BrowserEvidence } from '../runner/browser-evidence';
import type { YandexCompatibility } from '../runner/browsers';
import { normalizeBrowsers } from '../runner/browsers';
import { attemptBrowserIdentity } from '../runner/browser-evidence';
import { nativePlaywrightEnv, type NativeLaunch } from '../runner/native-execution';
import type { RunPlan } from '../runner/planning';
import { artifactHashes, publishSaved } from '../runner/publish-run';
import type { RunResult } from '../runner/run-result';
import { readSavedResult } from '../runner/saved-run-result';

const project = join(import.meta.dir, '../..');
const canonical = '/fixture/verified/yandex_browser';
const operationId = '12345678-1234-4234-8234-123456789abc';
const evidence: BrowserEvidence = {
  runtime: 'docker', os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64', daemonArch: 'arm64',
  emulation: true, playwrightVersion: '1.64.1', codeRevision: null,
  id: 'yandex', engine: 'chromium', product: 'Yandex Browser', browserVersion: '26.11.1.1112',
  engineVersion: '26.11.0.0', process: { pid: 123, executable: 'yandex_browser' },
};
const compatible: YandexCompatibility = {
  status: 'compatible', os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64',
  browserVersion: '26.11.1.1112', playwrightVersion: '1.64.1', evidence: ['fixture accepted evidence'],
};

test('macOS Yandex uses its own bundle identity without pretending to be Chrome', () => {
  expect(attemptBrowserIdentity('yandex', 'worker', 'darwin', 'arm64')).toEqual({
    engine: 'chromium', product: 'Yandex Browser', image: 'Yandex', versionSource: 'bundle',
  });
  expect(environment.isYandexBrowserEvidence({ ...evidence, os: 'darwin', arch: 'arm64',
    process: { pid: 123, executable: 'Yandex' } })).toBe(true);
  expect(environment.isYandexBrowserEvidence({ ...evidence, os: 'darwin',
    process: { pid: 123, executable: 'Google Chrome' } })).toBe(false);
});

test('native Playwright receives the Runner-verified Yandex binding without the unchecked source path', () => {
  const control = mkdtempSync(join(tmpdir(), 'r7-native-yandex-env-'));
  try {
    const launch = { control, browserCache: '/browser-cache', launchRef: '/fixture/launch' } as NativeLaunch;
    const env = nativePlaywrightEnv(launch, {
      R7_YANDEX_VERIFIED_EXECUTABLE: '/Applications/Yandex.app/Contents/MacOS/Yandex',
      R7_YANDEX_EXECUTABLE: '/unchecked/browser',
    });
    expect(env.R7_YANDEX_VERIFIED_EXECUTABLE).toBe('/Applications/Yandex.app/Contents/MacOS/Yandex');
    expect(env.R7_YANDEX_EXECUTABLE).toBeUndefined();
    expect(nativePlaywrightEnv(launch, {}).R7_YANDEX_VERIFIED_EXECUTABLE).toBeUndefined();
  } finally { rmSync(control, { recursive: true, force: true }); }
});

test.skipIf(process.env.R7_TEST_YANDEX_MAC !== '1')('official installed macOS Yandex passes preflight and binds the live worker', async () => {
  const executablePath = '/Applications/Yandex.app/Contents/MacOS/Yandex';
  const probe = await environment.probeBrowser('yandex', { env: { R7_YANDEX_EXECUTABLE: executablePath } });
  expect(probe).toMatchObject({ id: 'yandex', status: 'available', evidence: {
    os: 'darwin', product: 'Yandex Browser', process: { executable: 'Yandex' },
  } });
  const server = await chromium.launchServer({ executablePath, headless: true });
  const browser = await chromium.connect(server.wsEndpoint());
  try {
    const observed = await environment.observeAttemptBrowser({ id: 'yandex', engine: 'chromium',
      executablePath, core: false, experimental: true }, 'worker', browser.version(), server.process());
    expect(observed).toMatchObject({ actualBrowser: 'yandex', product: 'Yandex Browser',
      image: 'Yandex', versionSource: 'bundle', browserPid: server.process().pid });
  } finally { await browser.close(); await server.close(); }
}, 60_000);

test('compatibility allows only an exact five-field key with confirmed Yandex identity and evidence', () => {
  expect(typeof environment.checkYandexCompatibility).toBe('function');
  const check = environment.checkYandexCompatibility;
  expect(check(evidence, [compatible])).toBe(true);
  for (const [field, changed] of Object.entries({
    os: 'darwin', osVersion: 'ubuntu 24.10', arch: 'arm64', browserVersion: '26.11.1.1113', playwrightVersion: '1.64.2',
  })) {
    expect(check({ ...evidence, [field]: changed }, [compatible])).toBe(false);
    for (const incomplete of [undefined, '', 'unknown']) {
      expect(check({ ...evidence, [field]: incomplete }, [{ ...compatible, [field]: incomplete }])).toBe(false);
    }
  }
  const rejected: YandexCompatibility[] = [
    { ...compatible, evidence: [] }, { ...compatible, evidence: [' '] },
    { ...compatible, status: 'incompatible' }, { ...compatible, status: 'blocked' },
  ];
  for (const record of rejected) expect(check(evidence, [record])).toBe(false);
  for (const changed of [
    { id: 'chrome' }, { product: 'Google Chrome' }, { engine: 'webkit' }, { channel: 'chrome' },
    { process: { pid: 123, executable: 'chrome' } }, { process: { pid: 0, executable: 'yandex_browser' } },
  ] as const) {
    expect(check({ ...evidence, ...changed }, [compatible])).toBe(false);
  }
  expect(check(evidence, [])).toBe(false);
  expect(normalizeBrowsers('all')).toEqual(['chrome', 'edge', 'firefox', 'webkit']);
});

test('TypeScript accepts Runner with the first valid compatibility record in the JSON catalog', () => {
  const configPath = join(project, 'tsconfig.json');
  const tsConfig = ts.readConfigFile(configPath, ts.sys.readFile);
  expect(tsConfig.error).toBeUndefined();
  const { options, errors } = ts.parseJsonConfigFileContent(tsConfig.config, ts.sys, project);
  expect(errors).toEqual([]);

  const catalog = join(project, 'automation/catalog/yandex-compatibility.json');
  const runner = join(project, 'automation/runner/run.ts');
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile;
  let readCatalog = false;
  host.readFile = path => {
    if (resolve(path) !== catalog) return readFile(path);
    readCatalog = true;
    return JSON.stringify([compatible]);
  };

  // The catalog is read at runtime. Include the overlaid JSON explicitly so this
  // check still exercises the first nonempty catalog as a compiler input.
  const program = ts.createProgram([runner, catalog], options, host);
  const entry = program.getSourceFile(runner);
  expect(entry).toBeDefined();
  expect(readCatalog).toBe(true);
  const diagnostics = program.getSemanticDiagnostics(entry!).map(error =>
    `TS${error.code} ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`);
  expect(diagnostics).toEqual([]);
}, 15_000);

test('the shipped compatibility catalog has no accepted environments', () => {
  const path = join(project, 'automation/catalog/yandex-compatibility.json');
  expect(existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined).toEqual([]);
});

test('wrong executable never calls the browser launcher or records a binding', async () => {
  let launches = 0;
  let bound: string | undefined;
  const result = await environment.probeBrowser('yandex', {
    env: { R7_YANDEX_EXECUTABLE: '/bin/sh' },
    async launch() { launches++; throw Error('Unexpected launch'); },
    onYandexExecutable(value) { bound = value; },
  });
  expect(result.status).toBe('blocked');
  expect(JSON.stringify(result)).not.toContain('/bin/sh');
  expect(launches).toBe(0);
  expect(bound).toBeUndefined();
});

test('all six setup and product profiles use native UA and preserve their remaining desktop options', () => {
  const descriptor = {
    chrome: 'Desktop Chrome', edge: 'Desktop Edge', firefox: 'Desktop Firefox',
    webkit: 'Desktop Safari', yandex: 'Desktop Chrome', chromium: 'Desktop Chrome',
  } as const;
  for (const [id, name] of Object.entries(descriptor)) {
    const { userAgent, ...desktop } = devices[name];
    expect(userAgent).toBeTruthy();
    const setup = config.projects?.find(project => project.name === 'setup-' + id)?.use;
    const product = config.projects?.find(project => project.name === id)?.use;
    expect(setup).toMatchObject(desktop);
    expect(setup).not.toHaveProperty('userAgent');
    expect(product).not.toHaveProperty('userAgent');
    const { storageState, ...projectOptions } = product ?? {};
    expect(projectOptions).toEqual(setup!);
    expect(storageState).toEndWith('/private/auth/' + id + '/1.json');
    expect(setup?.channel).toBe(id === 'chrome' ? 'chrome' : id === 'edge' ? 'msedge' : undefined);
  }
});

type Event = { name: string; args?: string[]; id?: string; executable?: string; rawInput?: string; accounts?: number[] };

function temporary<T>(use: (root: string) => T): T {
  const directory = mkdtempSync(join(tmpdir(), 'r7-yandex-check-'));
  try { return use(directory); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

function runnerFixture(root: string, records: unknown = []) {
  mkdirSync(join(root, 'automation', 'catalog'), { recursive: true });
  cpSync(join(project, 'automation/runner'), join(root, 'automation/runner'), { recursive: true });
  cpSync(join(project, 'automation/catalog/entries.ts'), join(root, 'automation/catalog/entries.ts'));
  cpSync(join(project, 'automation/catalog/revoked.json'), join(root, 'automation/catalog/revoked.json'));
  cpSync(join(project, 'automation/settings.env'), join(root, 'automation/settings.env'));
  cpSync(join(project, 'package.json'), join(root, 'package.json'));
  symlinkSync(join(project, 'node_modules'), join(root, 'node_modules'), 'dir');
  cpSync(join(import.meta.dir, 'fixtures/yandex-runner/runner-fixture.txt'), join(root, 'automation/runner/fixture.ts'));
  writeFileSync(join(root, 'events.jsonl'), '');
  const tests = [
    { id: 'SM-0000', file: 'tests/web-pc/setup/SM-0000-fixture.setup.ts', role: 'setup' },
    { id: 'SM-0001', file: 'tests/web-pc/smoke/SM-0001-fixture.spec.ts', role: 'smoke' },
    { id: 'RG-0179', file: 'tests/web-pc/regress/RG-0179-fixture.spec.ts', role: 'regress' },
  ].map((entry, i) => {
    const source = `// Источник: fixture строка 12345678-1234-4234-9234-123456789ab${i}\n`;
    const path = join(root, entry.file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
    return { ...entry, sourceSha256: createHash('sha256').update(source).digest('hex'),
      registryRowId: '12345678-1234-4234-8234-123456789ab' + i };
  });
  writeFileSync(join(root, 'automation/catalog/web-pc.json'), JSON.stringify({ tests, campaignTests: [], issuedIds: [] }));
  const identities = Object.fromEntries(tests.map(({ id, role, file, registryRowId }) => [
    id, createHash('sha256').update(JSON.stringify(['tests', role, file, registryRowId, null])).digest('hex'),
  ]));
  writeFileSync(join(root, 'automation/catalog/frozen-identities.json'), JSON.stringify(identities));
  writeFileSync(join(root, 'automation/catalog/yandex-compatibility.json'), JSON.stringify(records));
  return {
    run(args: string[], mode = 'available') {
      writeFileSync(join(root, 'events.jsonl'), '');
      const reply = Bun.spawnSync([process.execPath, '--no-env-file', 'automation/runner/fixture.ts', ...args], {
        cwd: root, timeout: 6_000, env: {
          PATH: process.env.PATH, FIXTURE_MODE: mode, R7_NO_DOTENV: '1', BASE_URL: 'https://stand.invalid',
          R7_RUNNER_RUNTIME: 'docker', R7_YANDEX_EXECUTABLE: '/fixture/alias/browser',
          R7_YANDEX_VERIFIED_EXECUTABLE: '/fixture/untrusted-inherited/browser',
        },
      });
      const events = readFileSync(join(root, 'events.jsonl'), 'utf8').trim().split('\n').filter(Boolean)
        .map(line => JSON.parse(line) as Event);
      return { code: reply.exitCode, output: reply.stdout.toString() + reply.stderr.toString(), events };
    },
    runs: join(root, 'private/runs/run'),
  };
}

function saved(dir: string) {
  const read = (name: string) => readFileSync(join(dir, name), 'utf8');
  const plan: Pick<RunPlan, 'browsers' | 'setupProjects' | 'expected'> & {
    experimental?: true; browserAvailability?: BrowserAvailability[];
  } = JSON.parse(read('plan.json'));
  const result: RunResult = JSON.parse(read('result.json'));
  return { plan, result,
    markdown: read('report.md'), html: read('report.html') };
}

test('unverified Yandex is blocked with zero attempts while the neighboring Chrome plan continues', () => temporary(root => {
  const fixture = runnerFixture(root);
  const run = fixture.run(['--browsers', 'chrome,yandex', '--ids', 'SM-0001', '--local']);
  expect(run.code, run.output).not.toBe(0);
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const { plan, result } = saved(dir);
  expect(plan.browsers).toEqual(['chrome', 'yandex']);
  expect(plan.setupProjects).toEqual(['setup-chrome', 'setup-yandex']);
  expect(plan.browserAvailability?.map(item => item.status)).toEqual(['available', 'available']);
  expect(result.expected.map(pair => pair.project)).toEqual(['chrome', 'yandex']);
  expect(result.tests['SM-0000']['setup-yandex']).toMatchObject({ status: 'blocked', attempts: [] });
  expect(result.tests['SM-0001'].yandex).toMatchObject({ status: 'blocked', attempts: [] });
  expect(result.tests['SM-0001'].chrome.status).toBe('passed');
  expect(result.experimental).toBeUndefined();
  expect(run.events.filter(event => event.name === 'playwright').map(event => event.args?.[0]))
    .toEqual(['--list', '--project=setup-chrome', '--project=chrome']);
}));

test('malformed compatibility JSON fails closed while the neighboring Chrome plan continues', () => temporary(root => {
  const fixture = runnerFixture(root, {
    status: 'compatible', ...evidence, evidence: ['fixture accepted evidence'],
  });
  const run = fixture.run(['--browsers=chrome,yandex', '--ids=SM-0001', '--local']);
  expect(run.code, run.output).toBe(1);
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const { result } = saved(dir);
  expect(result.tests['SM-0000']['setup-yandex']).toMatchObject({ status: 'blocked', attempts: [] });
  expect(result.tests['SM-0001'].yandex).toMatchObject({ status: 'blocked', attempts: [] });
  expect(result.tests['SM-0001'].chrome.status).toBe('passed');
}));

const rawInvalidCatalog = '[{"status":';

test('syntactically broken Yandex catalog lets the mixed plan run Chrome and block Yandex', () => temporary(root => {
  const fixture = runnerFixture(root);
  writeFileSync(join(root, 'automation/catalog/yandex-compatibility.json'), rawInvalidCatalog);
  const run = fixture.run(['--browsers=chrome,yandex', '--ids=SM-0001', '--local']);
  expect(run.events.map(event => event.name)).toContain('probe');
  expect(run.code, run.output).toBe(1);
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const { result } = saved(dir);
  expect(result.tests['SM-0000']['setup-yandex']).toMatchObject({ status: 'blocked', attempts: [] });
  expect(result.tests['SM-0001'].yandex).toMatchObject({ status: 'blocked', attempts: [] });
  expect(result.tests['SM-0001'].chrome.status).toBe('passed');
}));

test('syntactically broken Yandex catalog leaves Chrome-only diagnostics available', () => temporary(root => {
  const fixture = runnerFixture(root);
  writeFileSync(join(root, 'automation/catalog/yandex-compatibility.json'), rawInvalidCatalog);
  const diagnostic = fixture.run(['--check-env', '--browsers=chrome']);
  expect(diagnostic.code, diagnostic.output).toBe(0);
  expect(diagnostic.events.map(event => event.name)).toEqual(['probe']);
  expect(JSON.parse(diagnostic.output).browsers).toMatchObject([{ id: 'chrome', status: 'available' }]);
}));

test('experimental mode rejects ambiguous options before discovery and keeps diagnostic modes read-only', () => temporary(root => {
  const fixture = runnerFixture(root);
  const bad = [
    ['--local'], ['--browsers=yandex'], ['--browsers=chrome', '--local'], ['--browsers=all', '--local'],
    ['--browsers=yandex,chrome', '--local'], ['--browsers=yandex,yandex', '--local'], ['--browsers=yandex,', '--local'],
    ['--browsers=chrome', '--browsers=yandex', '--local'], ['--browsers=yandex', '--browsers=chrome', '--local'],
    ['--browsers=yandex', '--browsers=yandex', '--local'], ['--browsers=yandex', '--local', '--publish'],
    ['--browsers=yandex', '--local', '--resume-publication', operationId],
  ];
  for (const args of bad) {
    const run = fixture.run(['--experimental-yandex', ...args]);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain('--experimental-yandex');
    expect(run.events).toEqual([]);
  }
  const diagnostic = fixture.run(['--experimental-yandex', '--check-env', '--browsers', 'yandex', '--local']);
  expect(diagnostic.code, diagnostic.output).toBe(0);
  expect(diagnostic.events.map(event => event.name)).toEqual(['probe']);
  expect(diagnostic.output).not.toContain(canonical);
  const listed = fixture.run(['--experimental-yandex', '--list', '--browsers=yandex', '--ids', 'SM-0001', '--local']);
  expect(listed.code, listed.output).toBe(0);
  expect(listed.events.map(event => event.name)).toEqual(['playwright', 'playwright']);
  expect(existsSync(join(root, 'private'))).toBe(false);
}));

test('experimental launch pins the path through setup, retry, account login and renewal, and expiry', () => temporary(root => {
  const fixture = runnerFixture(root);
  const run = fixture.run(['--experimental-yandex', '--browsers', 'yandex', '--ids=RG-0179', '--local']);
  expect(run.code, run.output).toBe(0);
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const { plan, result, markdown, html } = saved(dir);
  expect(plan.experimental).toBe(true);
  expect(result.experimental).toBe(true);
  expect(markdown).toContain('Экспериментальный прогон');
  expect(html).toContain('Экспериментальный прогон');
  expect(result.tests['RG-0179'].yandex.attempts.map(attempt => attempt.number)).toEqual([1, 2]);
  expect(result.tests['RG-0179'].yandex.flaky).toBe(true);
  expect(run.events.filter(event => event.name === 'login-or-renew' || event.name === 'expiry'
    || event.name === 'playwright' && event.args?.[0]?.startsWith('--project=')).map(event =>
    [event.name, event.accounts ?? event.args?.[0] ?? event.id, event.executable]))
    .toEqual([
      ['playwright', '--project=setup-yandex', canonical],
      ['login-or-renew', [2], canonical], ['login-or-renew', [3], canonical],
      ['login-or-renew', [1], canonical], ['expiry', 'yandex', canonical],
      ['playwright', '--project=yandex', canonical],
    ]);
  expect(run.events.find(event => event.args?.includes('--project=yandex'))?.args).toContain('--retries=1');
  expect(run.events.filter(event => event.name === 'playwright').every(event => event.rawInput === undefined)).toBe(true);
  for (const artifact of ['plan.json', 'result.json', 'report.md', 'report.html', 'playwright.json', 'phases/products-0001.json']) {
    expect(readFileSync(join(dir, artifact), 'utf8')).not.toMatch(/\/fixture\/(verified|alias|repointed)\//);
  }
  expect(run.output).not.toMatch(/\/fixture\/(verified|alias|repointed)\//);
}));

test('the regular exact match retains its Yandex binding when a later pair verifies and renews accounts', () => temporary(root => {
  const fixture = runnerFixture(root, [compatible]);
  const run = fixture.run(['--browsers=chrome,yandex', '--ids=SM-0001,RG-0179', '--local']);
  expect(run.code, run.output).toBe(0);
  const verification = run.events.filter(event => event.name === 'verify');
  expect(verification.filter(event => event.id === 'yandex').map(event => event.executable)).toEqual([canonical, canonical, canonical]);
  expect(verification.filter(event => event.id === 'chrome').every(event => !event.executable)).toBe(true);
  expect(run.events.filter(event => event.name === 'login-or-renew' && event.id === 'yandex')
    .every(event => event.executable === canonical)).toBe(true);
}));

test('a later Yandex package drift preserves both outcomes and drops only the actual admission', () => temporary(root => {
  const fixture = runnerFixture(root, [compatible]);
  const run = fixture.run(['--browsers=chrome,yandex', '--ids=SM-0001', '--local'], 'actual-version-drift');
  expect(run.code, run.output).toBe(0);
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const read = readSavedResult(readFileSync(join(dir, 'result.json')));
  if (read.kind !== 'v2') throw Error('Expected a v2 result');
  const { result } = read;
  expect(result.preflight).toContainEqual({ id: 'yandex', status: 'available', product: 'Yandex Browser', engine: 'chromium',
    browserVersion: '26.11.1.1112', engineVersion: '26.11.0.0' });
  const prep = result.tests['SM-0000']['setup-yandex'], products = result.tests['SM-0001'];
  expect(prep.attempts[0].yandexCompatibility).toEqual([{ os: 'linux', osVersion: 'ubuntu 24.04', arch: 'x64',
    playwrightVersion: '1.64.1', browserVersion: '26.11.1.1112' }]);
  expect(products.yandex.classification).toMatchObject({ outcome: 'flaky', evidenceApplicable: false });
  expect(products.yandex.classification.reason).toContain('yandex-compatibility-unconfirmed');
  for (const attempt of products.yandex.attempts) {
    expect(attempt.yandexCompatibility).toEqual([]);
    expect(attempt.evidence?.processes[0]).toMatchObject({ status: 'verified', browserVersion: '26.11.1.1113' });
    expect(attempt.evidence?.source.status).toBe('unknown');
  }
  expect(products.chrome.classification.outcome).toBe('passed');
}));

for (const args of [[], ['--publish']]) test(`v2 ${args.length ? 'explicit' : 'default'} publication admits saved bytes under lock before loading the token`, () => temporary(root => {
  const fixture = runnerFixture(root);
  const run = fixture.run(['--browsers=chrome', '--ids=SM-0001', ...args]);
  expect(run.code, run.output).toBe(1);
  expect(run.output).toContain('Fixture token read');
  expect(run.output).toContain('код выхода тестов — 0');
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const { result } = readSavedResult(readFileSync(join(dir, 'result.json')));
  const hashes = artifactHashes(dir);
  const tokenAccess = { name:'token', operationId:result.operationId, ...hashes, locked:true };
  expect(run.events.at(-1)).toEqual(tokenAccess);
  expect(result).toMatchObject({ schemaVersion: 2, publicationState: 'deferred', exitCode: 0, published: false });
  expect(run.output).toContain(result.operationId);
  const resumed = fixture.run(['--resume-publication', result.operationId]);
  expect(resumed.code, resumed.output).toBe(1);
  expect(resumed.output).toContain('Fixture token read');
  expect(resumed.output).toContain('код выхода тестов — 0');
  expect(resumed.events).toEqual([tokenAccess]);
  expect(artifactHashes(dir)).toEqual(hashes);
  expect(readdirSync(dir)).not.toContain('publication.json');
  expect(readdirSync(dir)).not.toContain('juxt-create.pending');
  writeFileSync(join(dir, 'publication.json'), '{fixture broken receipt');
  const malformed = fixture.run(['--resume-publication', result.operationId]);
  expect(malformed.code).toBe(1);
  expect(malformed.output).toContain('publication.json');
  expect(malformed.events).toEqual([]);
}));

test('setup-only v2 retains the requested setup and an empty product plan', () => temporary(root => {
  const fixture = runnerFixture(root);
  const run = fixture.run(['--browsers=chrome', '--ids=SM-0000', '--local']);
  expect(run.code, run.output).toBe(0);
  const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
  const { result } = readSavedResult(readFileSync(join(dir, 'result.json')));
  expect(result).toMatchObject({ schemaVersion: 2, expectedProductIds: [], expected: [],
    expectedSetup: [{ id: 'SM-0000', project: 'setup-chrome' }],
    tests: { 'SM-0000': { 'setup-chrome': { classification: { outcome: 'passed', evidenceApplicable: false } } } },
  });
  expect(readFileSync(join(dir, 'report.md'), 'utf8')).toContain('Продуктовые пары — 0. Строгих проходов — 0.');
}));

for (const mode of ['unbound', 'unavailable', 'absent', 'interrupted']) {
  test(`experimental ${mode} preserves the local operation and never starts setup`, () => temporary(root => {
    const fixture = runnerFixture(root);
    const run = fixture.run(['--experimental-yandex', '--browsers=yandex', '--ids=SM-0001', '--local'], mode);
    if (mode === 'interrupted') expect(run.code, run.output).toBe(143);
    else expect(run.code, run.output).toBe(1);
    expect(run.events.map(event => event.name)).toEqual(['playwright', 'probe']);
    const dir = join(fixture.runs, readdirSync(fixture.runs)[0]);
    const { plan, result, markdown, html } = saved(dir);
    expect(plan.experimental).toBe(true);
    expect(plan.setupProjects).toEqual(['setup-yandex']);
    expect(result.expected.map(pair => pair.project)).toEqual(['yandex']);
    expect(result.experimental).toBe(true);
    expect(result.tests['SM-0001'].yandex).toMatchObject({
      status: mode === 'interrupted' ? 'missing' : 'blocked', attempts: [],
    });
    expect(markdown).toContain('Экспериментальный прогон');
    expect(html).toContain('Экспериментальный прогон');
  }));
}

test('running account browsers for Yandex requires the verified executable and does not read the ambient one', async () => {
  const env = { R7_NO_DOTENV: process.env.R7_NO_DOTENV, R7_YANDEX_EXECUTABLE: process.env.R7_YANDEX_EXECUTABLE };
  const launch = spyOn(chromium, 'launch').mockRejectedValue(Error('Fixture launch stopped'));
  const signal = new AbortController().signal;
  try {
    delete process.env.R7_NO_DOTENV;
    process.env.R7_YANDEX_EXECUTABLE = '/fixture/ambient/browser';
    await expect(prepareAccounts([2], 'yandex', signal)).rejects.toThrow(/привязк/i);
    await expect(verifyPreparedAccount(1, 'yandex', signal)).rejects.toThrow(/привязк/i);
    expect(launch).not.toHaveBeenCalled();
    await expect(prepareAccounts([2], 'yandex', signal, { yandexExecutable: canonical })).rejects.toThrow('Fixture launch stopped');
    await expect(verifyPreparedAccount(1, 'yandex', signal, canonical)).rejects.toThrow('Fixture launch stopped');
    expect(launch.mock.calls.map(([options]) => [options?.executablePath, options?.channel]))
      .toEqual([[canonical, undefined], [canonical, undefined]]);
  } finally {
    launch.mockRestore();
    for (const key of Object.keys(env) as (keyof typeof env)[]) {
      if (env[key] === undefined) delete process.env[key]; else process.env[key] = env[key];
    }
  }
});

test('publisher excludes experimental results before touching receipts, claims, the client or a guard', async () => {
  const root = mkdtempSync(join(tmpdir(), 'r7-yandex-publish-'));
  const dir = join(root, 'run_' + operationId);
  mkdirSync(dir);
  const calls: string[] = [];
  const rpc = async () => { calls.push('client'); throw Error('Fixture RPC reached'); };
  const guard = async () => { calls.push('guard'); };
  const client = { checkRegistry: rpc, findReport: rpc, createReport: rpc, completeReportImages: rpc, record: rpc };
  try {
    const result = { operationId, startedAt: '2026-11-30T09:00:00.000Z', tests: {}, browsers: [], expectedProductIds: [],
      executedProductIds: [], outcome: 'passed', setupId: 'SM-0000', experimental: true,
      codeRevision: null, stand: null, finished: true, finishedAt: '2026-11-30T09:01:00.000Z', journal: '', published: false,
      docId: 0, expected: [], diagnostics: [], registry: { uncheckedIds: [] }, unmatchedTests: [],
      exitCode: 0, playwrightExitCode: 0, signal: null };
    writeFileSync(join(dir, 'result.json'), JSON.stringify(result));
    writeFileSync(join(dir, 'report.md'), 'fixture report');
    await expect(publishSaved(dir, client)).rejects.toThrow(/Экспериментальн/i);
    writeFileSync(join(dir, 'publication.json'), 'previous receipt');
    await expect(publishSaved(dir, client, guard)).rejects.toThrow(/Экспериментальн/i);
    expect(calls).toEqual([]);
    expect(readdirSync(dir).sort()).toEqual(['publication.json', 'report.md', 'result.json']);
    expect(readFileSync(join(dir, 'publication.json'), 'utf8')).toBe('previous receipt');
    rmSync(join(dir, 'publication.json'));
    delete (result as Partial<typeof result>).experimental;
    writeFileSync(join(dir, 'result.json'), JSON.stringify(result));
    await expect(publishSaved(dir, client)).rejects.toThrow('Fixture RPC reached');
    expect(calls).toEqual(['client']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('separate resume rejects a saved experiment before loading the Juxt token', () => temporary(root => {
  const fixture = runnerFixture(root);
  const dir = join(fixture.runs, 'run_' + operationId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'result.json'), JSON.stringify({ operationId, experimental: true }));
  const run = fixture.run(['--resume-publication', operationId]);
  expect(run.code).toBe(1);
  expect(run.output).toMatch(/Экспериментальн/i);
  expect(run.events).toEqual([]);
}));

test('both headed picker entries use the worker binding and stop before Xvfb when it is absent', () => temporary(root => {
  const script = join(root, 'picker-fixture.ts');
  cpSync(join(import.meta.dir, 'fixtures/yandex-runner/native-picker-fixture.txt'), script);
  const run = (executable?: string) => {
    const reply = Bun.spawnSync([process.execPath, '--no-env-file', script], {
      cwd: root, timeout: 6_000, env: {
        PATH: process.env.PATH, FIXTURE_PROJECT: project, R7_NO_DOTENV: '1',
        R7_YANDEX_EXECUTABLE: '/fixture/repointed/browser',
        ...(executable && { R7_YANDEX_VERIFIED_EXECUTABLE: executable }),
      },
    });
    expect(reply.exitCode, reply.stderr.toString()).toBe(0);
    return JSON.parse(reply.stdout.toString());
  };
  expect(run(canonical)).toEqual({
    errors: ['Fixture browser launch stopped', 'Fixture browser launch stopped'], displays: 2,
    executablePaths: [canonical, canonical], selected: [canonical, canonical],
  });
  const missing = run();
  expect(missing.displays).toBe(0);
  expect(missing.executablePaths).toEqual([]);
  expect(missing.errors).toHaveLength(2);
  expect(missing.errors.every((error: string) => /привязк/i.test(error))).toBe(true);
  expect(missing.selected).toEqual(['/__r7_yandex_not_configured__/browser', '/__r7_yandex_not_configured__/browser']);
}));

test('probe grants the resolved executable only after checking and closing the launched process', () => temporary(root => {
  const script = join(root, 'probe-fixture.ts');
  cpSync(join(import.meta.dir, 'fixtures/yandex-runner/probe-fixture.txt'), script);
  const reply = Bun.spawnSync([process.execPath, '--no-env-file', script], {
    cwd: root, timeout: 6_000, env: { PATH: process.env.PATH, FIXTURE_PROJECT: project, R7_NO_DOTENV: '1' },
  });
  expect(reply.exitCode, reply.stderr.toString()).toBe(0);
  const [closed, badProcess, closeFailed, aborted] = JSON.parse(reply.stdout.toString());
  const official = '/opt/yandex/browser/yandex_browser';
  const started = [['launch', 'chromium', official, null], ['close']];
  expect(closed.result).toMatchObject({ status: 'available', evidence: {
    browserVersion: '26.11.1.1112', engineVersion: '26.11.0.0', process: { executable: 'yandex_browser' },
  } });
  expect(closed.events).toEqual([...started, ['bound', official]]);
  for (const failed of [badProcess, closeFailed]) {
    expect(failed.result.status).toBe('blocked');
    expect(failed.events).toEqual(started);
  }
  expect(aborted).toEqual({ error: 'Fixture aborted', events: started });
  expect(JSON.stringify(closed.result)).not.toContain(official);
}));

test('expiry preparation forwards the operation binding to the account browser', () => temporary(root => {
  const script = join(root, 'expiry-fixture.ts');
  cpSync(join(import.meta.dir, 'fixtures/yandex-runner/expiry-fixture.txt'), script);
  const reply = Bun.spawnSync([process.execPath, '--no-env-file', script], {
    cwd: root, timeout: 6_000, env: {
      PATH: process.env.PATH, FIXTURE_PROJECT: project, FIXTURE_VERIFIED: canonical,
      R7_NO_DOTENV: '1', R7_YANDEX_EXECUTABLE: '/fixture/repointed/browser',
    },
  });
  expect(reply.exitCode, reply.stderr.toString()).toBe(0);
  expect(JSON.parse(reply.stdout.toString())).toEqual({
    failures: ['Открытие сессии владельца', 'Открытие сессии владельца'], executables: [canonical],
  });
}));

test('real probe adapter kills once after close failure and grants no Yandex binding', () => temporary(root => {
  const script = join(root, 'probe-fixture.ts');
  cpSync(join(import.meta.dir, 'fixtures/yandex-runner/probe-fixture.txt'), script);
  const reply = Bun.spawnSync([process.execPath, '--no-env-file', script, 'adapter'], {
    cwd: root, timeout: 9_000, env: { PATH: process.env.PATH, FIXTURE_PROJECT: project, R7_NO_DOTENV: '1' },
  });
  expect(reply.exitCode, reply.stderr.toString()).toBe(0);
  const observations = JSON.parse(reply.stdout.toString());
  expect(observations).toMatchObject([
    { id: 'yandex', mode: 'reject', result: { status: 'blocked' }, events: ['launch', 'close reject', 'kill'] },
    { id: 'yandex', mode: 'timeout', result: { status: 'blocked' }, events: ['launch', 'close timeout', 'kill'] },
    { id: 'chrome', mode: 'reject', result: { status: 'available' }, events: ['launch', 'close reject', 'kill'] },
  ]);
  expect(reply.stdout.toString()).not.toContain('/fixture/private/path');
}), 10_000);
