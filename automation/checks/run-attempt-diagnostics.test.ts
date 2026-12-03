import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import manifest from '../catalog/web-pc.json';
import type { JSONReportTest } from '@playwright/test/reporter';
import type { BrowserRuntime } from '../runner/browser-evidence';
import type { PhaseAttemptFact } from '../runner/phase-attempt-evidence';
import { allSpecs, buildRunResult, parsePlaywrightReport, type PhaseTestAssociation } from '../runner/run-result';
import { historicalCompletedRows, journalBody } from '../runner/publish-run';
import { readSavedResult } from '../runner/saved-run-result';
import { runReportName } from '../runner/report-name';

const revision = '1234567890abcdef1234567890abcdef12345678';
const project = join(import.meta.dir, '../..');

test('selected Runner operations retain setup, every attempt and their private diagnostics', () => {
  const root = mkdtempSync(join(tmpdir(), 'r7-results-'));
  try {
    mkdirSync(join(root, 'automation'));
    const home = join(root, 'home');
    mkdirSync(home);
    const system = { PATH: process.env.PATH, HOME: home, TMPDIR: home, BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' };
    for (const file of ['package.json', 'bun.lock']) cpSync(join(project, file), join(root, file));
    for (const part of ['runner', 'catalog', 'settings.env']) {
      cpSync(join(project, 'automation', part), join(root, 'automation', part), { recursive: true });
    }
    // Inject preflight evidence in this synthetic checkout so no browser process is needed.
    writeFileSync(join(root, 'fixture-run.ts'), `
      import { main } from './automation/runner/run';
      process.exitCode = await main(process.argv.slice(2), async (ids, { runtime }) => ids.map(id => id === 'firefox'
        ? { id, status: 'blocked', reason: 'Fixture: Firefox unavailable.' }
        : { id, status: 'available', evidence: {
          ...runtime, id, engine: 'chromium', product: 'Fixture browser',
          browserVersion: '1', engineVersion: '1', process: { pid: 1, executable: 'fixture' },
        } }));
    `);
    // This fixture exercises historical IDs and the campaign's expiry case.
    const catalog = { ...structuredClone(manifest), campaignTests: manifest.campaignTests
      .filter(entry => entry.id === 'RG-0179').map(entry => ({ ...entry })) };
    symlinkSync(join(project, 'node_modules'), join(root, 'node_modules'), 'dir');
    symlinkSync(join(project, 'automation/snapshots'), join(root, 'automation/snapshots'), 'dir');
    writeFileSync(join(root, 'playwright.config.ts'), `
      const port = new URL(process.env.BASE_URL).port;
      if (process.argv.includes('--list') && (
        (port === '17' && process.argv.includes('--project=*')) ||
        (port === '18' && process.argv.some(value => value.startsWith('--test-list=')))
      )) {
        process.on('SIGINT', () => {});
        process.kill(process.ppid, port === '17' ? 'SIGTERM' : 'SIGINT');
      }
      export default { testDir: './tests/web-pc', globalSetup: './global-setup.ts', projects: [
        ...['chrome', 'edge', 'firefox', 'webkit', 'yandex', 'chromium'].flatMap(name => [
          { name: 'setup-' + name, testMatch: /\\.setup\\.ts$/ },
          { name, testMatch: /\\.spec\\.ts$/, dependencies: ['setup-' + name] },
        ]),
      ] };
    `);
    writeFileSync(join(root, 'global-setup.ts'), `
      import { savePreparedState } from './automation/runner/accounts';
      import { appendFileSync } from 'node:fs';
      export default async () => {
        if (process.env.BASE_URL.endsWith(':9')) process.exit(17);
        if (process.env.BASE_URL.endsWith(':10')) { process.stdout.write('{oops'); process.stderr.write('echo SM'); process.exit(18); }
        if (process.env.BASE_URL.endsWith(':11')) process.kill(process.ppid, 'SIGINT');
        if (process.env.BASE_URL.endsWith(':16')) process.kill(process.ppid, 'SIGTERM');
        const port = new URL(process.env.BASE_URL).port;
        if (port === '21') appendFileSync(import.meta.path, '// fixture dependency drift\\n');
        if (!['12', '13', '14', '15', '19', '22', '23', '24'].includes(port)) return;
        const setupOnly=process.argv.includes('--project=setup-chromium');
        const phase = JSON.parse(process.env.R7_ATTEMPT_PHASE).phase;
        if (['22', '23'].includes(port) && phase === 'products-0002') process.exit(17);
        if (setupOnly) await savePreparedState({ storageState: async () => ({
          cookies: [{ name: 'team-at', value: 'fixture', domain: '127.0.0.1', path: '/', secure: false, expires: Date.now() / 1000 + 900 }],
          origins: [],
        }) }, 1, 'chromium');
        const attempt = { workerIndex: 0, retry: 0, status: 'passed', duration: 1,
          startTime: '2026-11-24T08:00:00.000Z', annotations: [], attachments: [], errors: [] };
        const spec = (title, file, projectName, extra = {}) => ({ title, file,
          tests: [{ projectName, annotations: [], expectedStatus: 'passed', results: [{ ...attempt, ...extra }] }] });
        const setup = spec('SM-0000 Fixture', 'setup/SM-0000-login.setup.ts', 'setup-chromium');
        const file = 'smoke/SM-0001-chats-section.spec.ts';
        const product = spec('SM-0001 Fixture', file, 'chromium', port === '12' ?
          { steps: [{ title: 'outer', error: {}, steps: [null] }] } :
          port === '14' ? { status: 'failed', error: { message: 123 } } : {});
        if (port === '19') {
          const scope = JSON.parse(process.env.R7_ATTEMPT_PHASE);
          const testId = 'a1234567890123456789-b1234567890123456789';
          setup.id = testId;
          product.id = 'bad-id (/synthetic/unsafe-id)';
          const observed = { type:'r7-browser-attempt-v1', description: JSON.stringify({
            key: { ...scope, project: 'setup-chromium', testId, workerIndex: 0, retry: 0 }, caseId: 'SM-0000', file: setup.file,
            observedAt: 'Mon, 30 Nov 2026 00:00:00 GMT (/synthetic/unsafe-date)',
            processes: [{ ordinal: 1, role: 'worker', status: 'unknown', reason: 'process-unconfirmed' }],
            runtime: { os: process.platform, arch: process.arch, playwrightVersion: '1.64.1' },
          }) };
          setup.tests[0].annotations.push(observed);
          setup.tests[0].results[0].annotations.push(observed);
        }
        const neighbor = port === '22' ? spec('SM-0003 Fixture', 'smoke/SM-0003-contacts-section.spec.ts', 'chromium')
          : spec('SM-0002 Fixture', 'smoke/SM-0002-calls-section.spec.ts', 'chromium');
        if (port === '24') {
          product.id = 'a'.repeat(20) + '-' + 'b'.repeat(20);
          neighbor.id = product.id;
        }
        const extras = port === '13' ? [
          spec('SM-0002 Fixture', 'smoke/SM-0002-calls-section.spec.ts', 'chromium'),
          spec('SM-0001 Fixture', file, 'firefox'),
        ] : port === '15' ? [
          spec('SM-0001 Second record', file, 'chromium'),
          spec('Invalid title echo SM', 'smoke/unknown.spec.ts', '__proto__'),
          spec('SM-0999 Unknown ID', 'smoke/SM-0999-unknown.spec.ts', 'chromium'),
        ] : ['22', '23', '24'].includes(port) ? [neighbor] : [];
        process.stdout.write(JSON.stringify({ errors: [], suites: [{ specs: setupOnly ? [setup] : port === '23' ? extras : [product,...extras] }],
          stats:{startTime:'2026-11-24T08:00:00.000Z',duration:1,expected:1,unexpected:0,flaky:0,skipped:0} }));
        process.exit(0);
      };
    `);
    for (const entry of [...catalog.tests, ...catalog.campaignTests]) {
      const { id, role, file } = entry;
      const target = join(root, file);
      mkdirSync(dirname(target), { recursive: true });
      const body = role === 'setup' ? `
        if (process.env.BASE_URL.endsWith(':8')) {
          await test.step('Авторский шаг входа', () => { throw Error('fixture login failure'); });
        }
        await savePreparedState({ storageState: async () => ({
          cookies: [{ name: 'team-at', value: 'fixture', domain: '127.0.0.1', path: '/', secure: false, expires: Date.now() / 1000 + 900 }],
          origins: [],
        }) }, 1, 'chromium');
      ` : id === 'SM-0001' ? `
        if (process.env.BASE_URL.endsWith(':6')) test.skip(true, 'Fixture skip reason');
        if (process.env.BASE_URL.endsWith(':7')) test.skip(true);
        if (process.env.BASE_URL.endsWith(':3') || (process.env.BASE_URL.endsWith(':4') && !info.retry)) {
          const file = info.outputPath('SM-fixture.txt');
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, 'private artifact');
          await info.attach('diagnostic', { path: file, contentType: 'text/plain' });
          const shot = info.outputPath('fixture.png');
          writeFileSync(shot, Buffer.from('89504e470d0a1a0a', 'hex'));
          await info.attach('screenshot', { path: shot, contentType: 'image/png' });
          await info.attach('inline screenshot', { body: Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc0000003010100c9fe92ef0000000049454e44ae426082', 'hex'), contentType: 'image/png' });
          await withTestCleanup({
            testInfo: info,
            page: { screenshot: async () => { throw Error('fixture has no browser'); } },
            cleanup: () => { throw Error('fixture cleanup failure'); },
          }, () => test.step('3. Авторский шаг', () => { throw Error('echo SM'); }));
        }
      ` : '';
      const header = role === 'setup' ? '' : readFileSync(join(project, file), 'utf8').split('\n')[0];
      writeFileSync(target, `${header}
        import { test } from '@playwright/test';
        import { mkdirSync, writeFileSync } from 'node:fs';
        import { dirname } from 'node:path';
        import { withTestCleanup } from '../../../automation/runner/test-cleanup';
        import { savePreparedState } from '../../../automation/runner/accounts';
        const boundaryControl = ['20', '21'].includes(new URL(process.env.BASE_URL).port);
        const tags = { tag: ['@${role === 'setup' ? 'smoke' : role}', '@accounts-${id === 'SM-0002' ? 2 : 1}'] };
        const body = async info => { ${body} };
        if (boundaryControl) {
          test('${id} Fixture', tags, async ({ request }, info) => {
            if (!request || process.env.R7_ATTEMPT_SOURCE || process.env.BUN_RUNTIME_TRANSPILER_CACHE_PATH !== undefined) {
              throw Error('unexpected custom source loader setting in the Playwright phase');
            }
            await body(info);
          });
        } else {
          test('${id} Fixture', tags, async ({}, info) => { await body(info); });
        }
      `);
      entry.sourceSha256 = createHash('sha256').update(readFileSync(target)).digest('hex');
    }
    writeFileSync(join(root, 'automation/catalog/web-pc.json'), JSON.stringify(catalog));

    const runs = join(root, 'private/runs/run');
    for (const [port, mode, code] of [[17, '--local', 143], [17, '--list', 143], [18, '--list', 130]] as const) {
      const cancelled = Bun.spawnSync([process.execPath, '--no-env-file', 'fixture-run.ts',
        mode, '--browsers', 'chromium', '--ids', 'SM-0001'], {
        cwd: root, timeout: 20_000,
        env: { ...system, R7_NO_DOTENV: '1', BASE_URL: `http://127.0.0.1:${port}` },
      });
      const output = cancelled.stdout.toString() + cancelled.stderr.toString();
      expect(cancelled.exitCode, output).toBe(code);
      expect(output).not.toMatch(/Listing tests:|Playwright не смог получить каталог|Материалы прогона/);
      expect(existsSync(runs)).toBe(false);
    }
    const operations = new Set<string>();
    function run(port: number, code: number | undefined, prepared = true, buildRevision = revision, ids = ['SM-0001'], browsers = 'chromium', expectedRevision: string | null = null) {
      const env = { ...system, R7_NO_DOTENV: '1', BASE_URL: `http://127.0.0.1:${port}`,
        R7_BUILD_REVISION: buildRevision, CORP_LOGIN_HOST: '127.0.0.1',
        R7_USER1_LOGIN: 'fixture-user', R7_USER1_PASSWORD: 'SM', ...(prepared ? { R7_USER1_FULL_NAME: 'Fixture Person' } : {}) };
      const proc = Bun.spawnSync([process.execPath, '--no-env-file', 'fixture-run.ts', '--local', '--browsers', browsers, '--ids', ids.join(',')],
        { cwd: root, env, timeout: 20_000 });
      const output = proc.stdout.toString() + proc.stderr.toString();
      if (code !== undefined) expect(proc.exitCode, output).toBe(code);
      expect(existsSync(join(root, 'private/runs/.runner-active'))).toBe(false);
      const dirs = readdirSync(runs).filter(name => !operations.has(name));
      expect(dirs).toHaveLength(1);
      operations.add(dirs[0]);
      const dir = join(runs, dirs[0]);
      const json = readFileSync(join(dir, 'result.json'), 'utf8');
      const report = readFileSync(join(dir, 'report.md'), 'utf8');
      const readBack = readSavedResult(Buffer.from(json));
      expect(readBack.kind).toBe('v2');
      const saved = readBack.result;
      expect(dirs[0]).toEndWith(saved.operationId);
      expect(report).toContain(saved.operationId);
      expect(output + json + report).not.toContain('echo SM');
      expect(saved).toMatchObject({ codeRevision: expectedRevision, expectedProductIds: ids, setupId: 'SM-0000',
        published: false, docId: 0, journal: '' });
      return { dir, saved, report, output, exitCode: proc.exitCode, setup: saved.tests['SM-0000']['setup-chromium'], product: saved.tests[ids[0]].chromium };
    }

    const success = run(2, 0);
    expect(success.setup).toMatchObject({ status: 'passed', role: 'setup' });
    expect(success.product).toMatchObject({ passed: true, flaky: false, retryCount: 0 });
    expect(success.saved.executedProductIds).toEqual(['SM-0001']);
    expect(success.product.registryRowId).toMatch(/^[0-9a-f-]{36}$/);
    expect(success.report).not.toContain(revision);
    const operationPlan = JSON.parse(readFileSync(join(success.dir, 'plan.json'), 'utf8'));
    expect(operationPlan).toMatchObject({ codeRevision: null, browserEnvironment: { codeRevision: null },
      browserAvailability: [{ status: 'available', evidence: { codeRevision: null } }] });
    for (const [phase, caseId, project] of [['products-0001', 'SM-0001', 'chromium'], ['setup-chromium', 'SM-0000', 'setup-chromium']]) {
      const savedPhase = JSON.parse(readFileSync(join(success.dir, 'phases', `${phase}.json`), 'utf8'));
      expect(savedPhase).toMatchObject({ codeRevision: null, evidenceVersion: 1, attemptFacts: [{
        caseId, requestedBrowser: 'chromium', key: { operationId: success.saved.operationId, phase, project, workerIndex: 0, retry: 0 },
        observedAt: null, processes: [], processReason: 'observation-missing',
        source: { status: 'unknown' }, revision: { confirmed: null },
      }] });
    }
    expect(success.saved).toMatchObject({
      schemaVersion: 2, publicationState: 'local',
      expectedSetup: [{ id: 'SM-0000', project: 'setup-chromium' }],
      preflight: [{ id: 'chromium', status: 'available', browserVersion: '1' }],
    });
    expect(success.product).toMatchObject({
      requestedBrowser: 'chromium', classification: { outcome: 'passed', evidenceApplicable: false },
      attempts: [{ number: 1, retry: 0, workerIndex: 0, phase: 'products-0001', evidence: {
        key: { phase: 'products-0001', project: 'chromium' },
        source: { status: 'unknown', reason: 'source-loader-unavailable' }, revision: { confirmed: null },
      } }],
    });
    expect(success.setup.attempts).toMatchObject([{ phase: 'setup-chromium', evidence: {
      key: { project: 'setup-chromium' }, caseId: 'SM-0000',
    } }]);
    expect(readdirSync(join(success.dir,'phases')).filter(name=>name.endsWith('.json')).sort()).toEqual(['products-0001.json','setup-chromium.json']);
    const resultBytes = readFileSync(join(success.dir, 'result.json'));
    for (const change of [
      (data: any) => { data.tests['SM-0001'].chromium.attempts[0].evidence.key.phase = 'setup-chromium'; },
      (data: any) => { data.tests['SM-0001'].chromium.attempts[0].evidence.file = 'smoke/SM-0002-calls-section.spec.ts'; },
      (data: any) => { data.tests['SM-0001'].chromium.attempts[0].evidence.source.observedSha256 = 'a'.repeat(64); },
      (data: any) => { data.tests['SM-0001'].chromium.classification.evidenceApplicable = true; },
      (data: any) => { data.expectedSetup.push(data.expectedSetup[0]); },
    ]) {
      const damaged = JSON.parse(resultBytes.toString('utf8'));
      change(damaged);
      expect(() => readSavedResult(Buffer.from(JSON.stringify(damaged)))).toThrow(/повреждён/i);
    }
    rmSync(join(success.dir, 'plan.json'));
    rmSync(join(success.dir, 'phases'), { recursive: true });
    expect(readSavedResult(resultBytes).result.tests['SM-0001'].chromium).toMatchObject({
      classification: { outcome: 'passed', evidenceApplicable: false },
    });

    // Copy the runner and config into a clean Git root. Its symlinked Playwright
    // packages still lack byte provenance, even at a stable tracked HEAD.
    writeFileSync(join(root, '.gitignore'), '/node_modules\n/automation/snapshots\n/home\n/private\n');
    const git = (...args: string[]) => {
      const child = Bun.spawnSync(['git', ...args], { cwd: root, env: { ...system, LC_ALL: 'C' } });
      expect(child.exitCode, child.stderr.toString()).toBe(0);
      return child.stdout.toString().trim();
    };
    git('init', '-q');
    git('add', '--', '.gitignore', 'package.json', 'bun.lock', 'playwright.config.ts',
      'automation/runner', 'automation/catalog', 'automation/settings.env', 'fixture-run.ts', 'global-setup.ts', 'tests/web-pc');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Synthetic Runner fixture');
    const head = git('rev-parse', 'HEAD');
    expect(git('status', '--porcelain')).toBe('');

    for (const [port, revisionReason] of [[20, 'revision-dependencies-unverified'], [21, 'revision-drift']] as const) {
      const boundaryRun = run(port, 0, true, revision, ['SM-0001'], 'chromium', head);
      for (const [phase, caseId] of [['products-0001', 'SM-0001'], ['setup-chromium', 'SM-0000']]) {
        const entry = catalog.tests.find(record => record.id === caseId)!;
        const raw = readFileSync(join(boundaryRun.dir, 'phases', phase + '.json'), 'utf8');
        expect(JSON.parse(raw).attemptFacts).toMatchObject([{ caseId, source: {
          status: 'unknown', expectedSha256: entry.sourceSha256, reason: 'source-loader-unavailable',
        }, revision: { candidate: head, confirmed: null, reason: revisionReason } }]);
        expect(raw).not.toContain('loadedSha256');
        expect(raw).not.toContain('observedSha256');
        expect(raw).not.toContain('R7_ATTEMPT_SOURCE');
        expect(raw).not.toContain(root);
      }
    }
    expect(git('status', '--porcelain')).toBe('M global-setup.ts');

    const unsafe = run(19, 0);
    expect(unsafe.product.status).toBe('passed');
    expect(unsafe.setup.status).toBe('passed');
    const unsafeSetupPhase = readFileSync(join(unsafe.dir, 'phases/setup-chromium.json'), 'utf8');
    const unsafeProductPhase = readFileSync(join(unsafe.dir, 'phases/products-0001.json'), 'utf8');
    expect(unsafeSetupPhase).not.toContain('/synthetic/unsafe-date');
    expect(unsafeProductPhase).not.toContain('/synthetic/unsafe-id');
    expect(JSON.parse(unsafeSetupPhase).attemptFacts).toMatchObject([{ observedAt: null, processes: [], processReason: 'annotation-invalid' }]);
    expect(JSON.parse(unsafeProductPhase).attemptFacts).toEqual([]);

    const unavailable = run(2, 1, true, revision, ['SM-0001'], 'firefox,chromium');
    expect(unavailable.saved).toMatchObject({ outcome: 'incomplete', browsers: ['firefox', 'chromium'],
      expected: [{ id: 'SM-0001', project: 'firefox' }, { id: 'SM-0001', project: 'chromium' }] });
    expect(unavailable.saved.tests['SM-0000']['setup-firefox']).toMatchObject({ status: 'blocked', attempts: [] });
    expect(unavailable.saved.tests['SM-0001'].firefox).toMatchObject({ status: 'blocked', attempts: [] });
    expect(unavailable.product.status).toBe('passed');
    expect(readdirSync(join(unavailable.dir, 'phases')).filter(name => name.endsWith('.json')).sort())
      .toEqual(['products-0001.json', 'setup-chromium.json']);
    expect(JSON.parse(readFileSync(join(unavailable.dir, 'plan.json'), 'utf8')).browserAvailability)
      .toMatchObject([{ id: 'firefox', status: 'blocked' }, { id: 'chromium', status: 'available' }]);

    const nativeExpiry = run(2, 1, true, revision, ['SM-0001', 'RG-0179']);
    expect(nativeExpiry.saved.tests['RG-0179'].chromium).toMatchObject({
      status: 'blocked', attempts: [], reason: expect.stringMatching(/native.*блокировк/),
    });
    expect(nativeExpiry.saved.tests['SM-0001'].chromium.status).toBe('passed');

    const mixed = run(2, 1, true, revision, ['SM-0001','SM-0002']);
    expect(mixed.setup.attempts).toHaveLength(1);
    expect(mixed.product.status).toBe('passed');
    expect(mixed.saved.tests['SM-0002'].chromium).toMatchObject({status:'blocked', attempts:[]});
    expect(mixed.saved.executedProductIds).toEqual(['SM-0001']);
    expect(mixed.saved.preparation).toMatchObject([{role:'П2',message:'Не задан R7_USER2_LOGIN.'}]);
    const onlyBlocked = run(2, 1, true, revision, ['SM-0002']);
    expect(onlyBlocked.setup.status).toBe('passed');
    expect(onlyBlocked.saved.executedProductIds).toEqual([]);

    const failed = run(3, 1);
    expect(failed.saved.operationId).not.toBe(success.saved.operationId);
    expect(Date.parse(failed.saved.startedAt) - Date.parse(success.saved.startedAt)).toBeLessThan(60_000);
    expect(failed.product.attempts.map(({ number, status }: { number: number; status: string }) => [number, status]))
      .toEqual([[1, 'failed'], [2, 'failed']]);
    expect(failed.report).toContain('fixture cleanup failure');
    const summary = 'Продуктовые пары — 1. Строгих проходов — 0. Прошли по Playwright с первой попытки — 0. Нестабильных — 0. Упало — 1.';
    for (const body of [failed.report, journalBody(failed.saved), readFileSync(join(failed.dir, 'report.html'), 'utf8')]) {
      expect(body).toContain(summary);
      expect(body).toContain('fixture cleanup failure');
    }
    expect(failed.product.attempts[0]).toMatchObject({ step: '3. Авторский шаг', expectation: expect.stringContaining('открыт раздел «Чаты»'), error: expect.stringContaining('echo ***'),
      cleanupErrors: ['fixture cleanup failure'] });
    const html = readFileSync(join(failed.dir, 'report.html'), 'utf8');
    for (const attempt of failed.product.attempts) {
      const images = attempt.artifacts.filter((path: string) => path.endsWith('.png'));
      expect(images).toHaveLength(2);
      expect(images.map((path: string) => readFileSync(join(failed.dir,path)).toString('hex')))
        .toEqual(['89504e470d0a1a0a','89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc0000003010100c9fe92ef0000000049454e44ae426082']);
      const shot = attempt.artifacts.find((path: string) => path.endsWith('.png'));
      expect(shot).toBeDefined();
      expect(failed.report).toContain(`![Снимок экрана · SM-0001 · попытка ${attempt.number}](${shot})`);
      expect(html).toContain(`src="${shot}"`);
    }
    const [attachment] = failed.product.attempts[0].artifacts;
    expect(isAbsolute(attachment)).toBe(false);
    expect(failed.report).toContain(`](${attachment})`);
    expect(readFileSync(join(failed.dir, attachment), 'utf8')).toBe('private artifact');
    const raw = readFileSync(join(failed.dir, 'playwright.json'), 'utf8');
    expect(raw).toContain(attachment);
    expect(raw).not.toContain('echo SM');
    expect(raw).not.toContain(root);
    expect(readFileSync(join(failed.dir, 'first-failure.jsonl'), 'utf8')).not.toContain('echo SM');
    for(const file of readdirSync(join(failed.dir,'phases')).filter(name=>name.endsWith('.json'))){
      const checkpoint=readFileSync(join(failed.dir,'phases',file),'utf8');
      expect(checkpoint).not.toContain('echo SM');expect(checkpoint).not.toContain(root);expect(checkpoint).not.toContain('SM-fixture');
    }
    const checkpoint = JSON.parse(readFileSync(join(failed.dir,'phases/products-0001.json'),'utf8'));
    const inline = allSpecs(checkpoint.report.suites)[0].tests[0].results[0].attachments
      .find((item: {name:string}) => item.name === 'inline screenshot');
    if (!inline?.path) throw Error('Inline PNG checkpoint lacks a saved path.');
    expect(inline.path).toMatch(/^phases\/products-0001\/attachments\//);
    expect(inline.body).toBeUndefined();
    expect(readFileSync(join(failed.dir,inline.path)).toString('hex')).toBe('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc0000003010100c9fe92ef0000000049454e44ae426082');

    const earlyFailure=run(3,1,true,revision,['SM-0001','SM-0003']);
    expect(earlyFailure.saved.playwrightExitCode).toBe(1);
    expect(earlyFailure.saved.tests['SM-0001'].chromium.status).toBe('failed');
    expect(earlyFailure.saved.tests['SM-0003'].chromium.status).toBe('passed');
    expect(earlyFailure.saved.tests['SM-0000']['setup-chromium'].attempts).toHaveLength(1);
    for(const attachment of earlyFailure.saved.tests['SM-0001'].chromium.attempts[0].artifacts)
      expect(readFileSync(join(earlyFailure.dir,attachment)).length).toBeGreaterThan(0);
    expect(readdirSync(join(earlyFailure.dir,'phases')).filter(name=>name.endsWith('.json')).sort())
      .toEqual(['products-0001.json','products-0002.json','setup-chromium.json']);

    const flaky = run(4, 0);
    expect(flaky.product).toMatchObject({ passed: true, flaky: true, retryCount: 1 });
    expect(flaky.product.attempts[0].error).toContain('echo ***');
    expect(flaky.product.attempts[1].status).toBe('passed');

    const skipped = run(6, 0);
    expect(skipped.product).toMatchObject({ status: 'skipped', reason: 'Fixture skip reason' });
    expect(skipped.saved.executedProductIds).toEqual([]);
    expect(run(7, 1).product).toMatchObject({ status: 'skipped', reason: expect.stringContaining('причин') });
    const blocked = run(8, 1);
    expect(blocked.setup.status).toBe('failed');
    expect(blocked.product).toMatchObject({ status: 'blocked', attempts: [] });
    expect(blocked.saved.executedProductIds).toEqual([]);

    for (const [port, exit, expected] of [[9, 17, /JSON/], [10, 18, /JSON/], [11, 130, /SIGINT/], [16, 143, /SIGTERM/]] as const) {
      const incomplete = run(port, exit);
      expect(incomplete.product.status).toBe('missing');
      expect(incomplete.saved.executedProductIds).toEqual([]);
      expect(incomplete.report).toMatch(expected);
    }
    for (const port of [12, 14]) {
      const corrupt = run(port, 1);
      expect(corrupt.saved).toMatchObject({ outcome: 'incomplete', playwrightExitCode: 0, executedProductIds: [] });
      expect(corrupt.product).toMatchObject({ status: 'missing', attempts: [] });
      expect(corrupt.report).toContain('повреждённый или неполный JSON');
    }
    const extra = run(13, 1);
    expect(extra.saved.playwrightExitCode).toBe(0);
    expect(extra.product.status).toBe('passed');
    expect(extra.saved.expected.map(({ id, project }: { id: string; project: string }) => [id, project])).toEqual([['SM-0001', 'chromium']]);
    expect(extra.saved.executedProductIds).toEqual(['SM-0001', 'SM-0002']);
    expect(extra.saved.tests['SM-0002'].chromium).toMatchObject({ status: 'passed', outsidePlan: true, attempts: [{ number: 1, status: 'passed' }] });
    expect(extra.saved.tests['SM-0001'].firefox).toMatchObject({ status: 'passed', outsidePlan: true, attempts: [{ number: 1, status: 'passed' }] });
    expect(extra.report).toContain('вне плана');

    const wrongPhase = [22, 23].map(port => {
      try {
        const id = port === 22 ? 'SM-0003' : 'SM-0002';
        const state = run(port, undefined, true, revision, ['SM-0001', id]);
        return { port, exitCode: state.exitCode, current: state.product.status, neighbor: state.saved.tests[id].chromium.status,
          loggedPass: state.output.includes('SM-0001 · chromium: passed'),
          extra: state.saved.unmatchedTests.map(row => ({ id: row.id, outsidePlan: row.test.outsidePlan,
            status: row.test.status, phase: (row.test.attempts[0] as { phase?: string }).phase })),
        };
      } catch (error) {
        return { port, error: String(error) };
      }
    });
    const neighboringObservation = { outsidePlan: true, status: 'passed', phase: 'products-0001' } as const;
    expect(wrongPhase).toEqual([
      { port: 22, exitCode: 17, current: 'passed', neighbor: 'missing', loggedPass: true, extra: [{ id: 'SM-0003', ...neighboringObservation }] },
      { port: 23, exitCode: 1, current: 'missing', neighbor: 'blocked', loggedPass: false, extra: [{ id: 'SM-0002', ...neighboringObservation }] },
    ]);

    const duplicateKey = run(24, 1);
    for (const id of ['SM-0001', 'SM-0002']) {
      expect(duplicateKey.saved.tests[id].chromium.attempts[0]).toMatchObject({
        phase: 'products-0001', evidence: null, evidenceMissing: 'duplicate-attempt-key',
      });
    }

    const conflicting = run(15, 1);
    expect(conflicting.product).toMatchObject({ status: 'missing', attempts: [] });
    expect(conflicting.saved.executedProductIds).toEqual(['SM-0001', 'SM-0999']);
    expect(conflicting.saved.unmatchedTests).toHaveLength(3);
    expect(conflicting.saved.unmatchedTests.map((item: { test: { status: string } }) => item.test.status))
      .toEqual(['passed', 'passed', 'passed']);
    expect(conflicting.saved.tests['SM-0999'].chromium.status).toBe('passed');
    expect(conflicting.report).toContain('Некорректный ID');

    const prep = run(2, 1, false);
    expect(prep.product).toMatchObject({status:'blocked', attempts:[]});
    expect(prep.setup).toMatchObject({status:'blocked', attempts:[]});
    expect(prep.saved.preparation).toContainEqual({
      browserId: 'chromium', role: 'П1', step: 'Конфигурация', message: 'Не задан R7_USER1_FULL_NAME.',
    });

    const publicationPreload = join(home, 'publication-preload.ts');
    const fixtureDocs = join(home, 'reports.json');
    writeFileSync(publicationPreload, `
      import { existsSync, readFileSync, writeFileSync } from 'node:fs';
      import { journalDocumentMarkdown } from '../automation/runner/journal-document';
      const file = ${JSON.stringify(fixtureDocs)};
      const docs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
      const response = (id, result) => new Response(JSON.stringify({jsonrpc:'2.0', id, result}), {
        headers: {'Content-Type':'application/json'},
      });
      globalThis.fetch = async (url, init) => {
        if (url !== 'https://juxtaboard.com/api/mcp') throw Error('Forbidden fixture network');
        const request = JSON.parse(String(init.body));
        if (request.method === 'initialize') return response(request.id, {});
        if (request.method === 'notifications/initialized') return new Response(null, {status:202});
        const {name, arguments: args} = request.params;
        const finish = value => response(request.id, {content:[{type:'text',text:JSON.stringify(value)}]});
        if (name === 'doc_tree') return finish({nodes:docs});
        if (name === 'doc_get_content') {
          const doc = docs.find(item => item.id === args.documentId);
          return finish({markdown: doc.markdown + (process.env.FIXTURE_CHANGED_JOURNAL ? '\\nForeign edit' : '')});
        }
        if (name === 'doc_upsert') {
          if (args.documentId) throw Error('Unexpected document update');
          const id = 3400 + docs.length;
          docs.push({id, parentId:args.parentId, type:'document', name:args.name, markdown:journalDocumentMarkdown(args.body)});
          writeFileSync(file, JSON.stringify(docs));
          return finish({documentId:id});
        }
        throw Error('Unexpected fixture RPC ' + name);
      };
    `);
    const publishEnv = { ...system, R7_NO_DOTENV: '1', BASE_URL: 'http://127.0.0.1:2', CORP_LOGIN_HOST: '127.0.0.1',
      R7_USER1_LOGIN: 'fixture-user', R7_USER1_PASSWORD: 'SM', R7_USER1_FULL_NAME: 'Fixture Person', JUXT_TOKEN_CODEX: 'synthetic-juxt-token' };
    const invoke = (file: string, args: string[], env = publishEnv) => {
      const proc = Bun.spawnSync([process.execPath, '--no-env-file', '--preload', publicationPreload, file, ...args],
        { cwd: root, env, timeout: 20_000 });
      return { exit: proc.exitCode, output: proc.stdout.toString() + proc.stderr.toString() };
    };
    const normal = invoke('fixture-run.ts', ['--browsers', 'chromium', '--ids', 'SM-0001']);
    expect(normal.exit, normal.output).toBe(1);
    expect(normal.output).toContain('код выхода тестов — 0');
    expect(normal.output).toContain('SM-0001 · chromium — отложено');
    const published = readdirSync(runs).filter(name => !operations.has(name));
    expect(published).toHaveLength(1);
    operations.add(published[0]);
    const publishDir = join(runs, published[0]);
    const original = ['result.json', 'report.md'].map(name => readFileSync(join(publishDir, name)));
    const originalResult = readSavedResult(original[0]).result;
    expect(originalResult).toMatchObject({ publicationState:'deferred', docId:0, published:false, exitCode:0 });
    const args = ['--resume-publication', originalResult.operationId];
    const resumed = invoke('automation/runner/run.ts', args);
    expect(resumed.exit, resumed.output).toBe(1);
    expect(resumed.output).toContain(`Прогон ${runReportName(originalResult.startedAt, originalResult.finishedAt)}.`);
    expect(resumed.output).toContain('код выхода тестов — 0');
    expect(resumed.output).toContain('SM-0001 · chromium — отложено');
    const edited = invoke('automation/runner/run.ts', args, { ...publishEnv, FIXTURE_CHANGED_JOURNAL:'1' } as typeof publishEnv);
    expect(edited.exit, edited.output).toBe(1);
    expect(edited.output).toContain('код выхода тестов — 0');
    expect(edited.output).toContain('Изменилось содержимое журнала');
    expect(JSON.parse(readFileSync(fixtureDocs, 'utf8'))).toHaveLength(1);
    expect(['result.json', 'report.md'].map(name => readFileSync(join(publishDir, name)))).toEqual(original);
    expect(readdirSync(runs)).toHaveLength(operations.size);

    rmSync(join(root, 'automation/snapshots'));
    const noSnapshot = run(2, 0, true, '');
    expect(noSnapshot.report).toContain('Кандидат редакции — не определён');
    expect(noSnapshot.report).toContain('UUID');
    expect(noSnapshot.product.registryRowId).toBeUndefined();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 90_000);

test('a successful setup and mismatching Playwright records leave planned pairs incomplete', async () => {
  const setupFile = 'setup/SM-0000-login.setup.ts';
  const productFile = 'smoke/SM-0001-chats-section.spec.ts';
  const observed = { workerIndex: 0, retry: 0, status: 'passed', duration: 1,
    startTime: '2026-11-24T08:00:00.000Z', annotations: [], attachments: [], errors: [] };
  function spec(id: string, file: string, projectName: string) {
    return { file, title: id + ' Fixture', tests: [{ projectName, annotations: [], expectedStatus: 'passed', results: [observed] }] };
  }
  const report = parsePlaywrightReport(JSON.stringify({ errors: [], suites: [{ specs: [
    spec('SM-0000', setupFile, 'setup'),
    spec('SM-0001', productFile, 'firefox'),
    spec('SM-0001', 'smoke/wrong.spec.ts', 'chromium'),
  ] }] }));
  const { result } = await buildRunResult({
    plan: { setupId: 'SM-0000', setupFile, expectedProductIds: ['SM-0001'], browsers: ['chromium'],
      expected: [{ id: 'SM-0001', project: 'chromium', file: productFile }] },
    startedAt: new Date(observed.startTime), runDir: '/unused', operationId: 'fixture',
    report, stand: null, finished: true, playwrightExitCode: 0, signal: null, diagnostics: [], failures: [],
  });
  expect(result).toMatchObject({ finished: true, outcome: 'incomplete', exitCode: 1, executedProductIds: ['SM-0001'] });
  expect(result.tests['SM-0000'].setup.status).toBe('passed');
  expect(result.tests['SM-0001'].chromium).toMatchObject({ status: 'missing', attempts: [] });
  expect(result.tests['SM-0001'].firefox.status).toBe('passed');
  expect(result.unmatchedTests).toMatchObject([{ id: 'SM-0001', project: 'chromium', test: { file: 'smoke/wrong.spec.ts', status: 'passed' } }]);
});

test('an interruption before the configured retry does not publish a final failure',async()=>{
  const file='smoke/SM-0001-chats-section.spec.ts';
  const report=parsePlaywrightReport(JSON.stringify({errors:[],suites:[{specs:[{file,title:'SM-0001 Fixture',tests:[{
    projectName:'chromium',annotations:[],expectedStatus:'passed',results:[{workerIndex:0,retry:0,status:'failed',
      duration:10,startTime:'2026-11-24T08:00:00.000Z',annotations:[],attachments:[],errors:[{message:'first attempt failed'}]}],
  }]}]}]}));
  const {result}=await buildRunResult({
    plan:{setupId:'SM-0000',setupFile:'setup/SM-0000-login.setup.ts',expectedProductIds:['SM-0001'],browsers:['chromium'],expected:[{id:'SM-0001',project:'chromium',file}]},
    runDir:tmpdir(),operationId:'fixture',startedAt:new Date(),stand:null,report,finished:false,playwrightExitCode:130,
    signal:'SIGINT',diagnostics:[],failures:[],interruptedPairs:new Set(['SM-0001:chromium']),
  });
  expect(result.tests['SM-0001'].chromium.status).toBe('interrupted');
  expect(result.tests['SM-0001'].chromium.attempts[0].status).toBe('failed');
  expect(result.executedProductIds).toEqual(['SM-0001']);
  expect(historicalCompletedRows(result)).toEqual([]);
});

test('observed setup projects outside the plan keep their setup role and retry evidence', async () => {
  const setupFile = 'setup/SM-0000-login.setup.ts';
  const passed = { workerIndex: 0, retry: 0, status: 'passed', duration: 1,
    startTime: '2026-11-24T08:00:00.000Z', annotations: [], attachments: [], errors: [] };
  const failed = { ...passed, status: 'failed', error: { message: 'first setup attempt failed' } };
  const report = parsePlaywrightReport(JSON.stringify({ errors: [], suites: [{ specs: [{
    file: setupFile, title: 'SM-0000 Fixture', tests: [
      { projectName: 'setup-chrome', annotations: [], expectedStatus: 'passed', results: [passed] },
      { projectName: 'setup-edge', annotations: [], expectedStatus: 'passed', results: [failed, { ...passed, retry: 1 }] },
      { projectName: 'setup', annotations: [], expectedStatus: 'passed', results: [passed] },
    ],
  }] }] }));
  const { result } = await buildRunResult({
    plan: { setupId: 'SM-0000', setupFile, setupProjects: ['setup-chrome'],
      expectedProductIds: [], browsers: ['chrome'], expected: [] },
    startedAt: new Date(passed.startTime), runDir: '/unused', operationId: 'fixture',
    report, stand: null, finished: true, playwrightExitCode: 0, signal: null, diagnostics: [], failures: [],
  });

  expect(result.executedProductIds).toEqual([]);
  expect(result.tests['SM-0000']['setup-chrome']).toMatchObject({ role: 'setup', status: 'passed' });
  expect(result.tests['SM-0000']['setup-edge']).toMatchObject({
    role: 'setup', outsidePlan: true, status: 'passed', flaky: true,
    attempts: [
      { number: 1, status: 'failed', error: 'first setup attempt failed' },
      { number: 2, status: 'passed' },
    ],
  });
  expect(result.tests['SM-0000'].setup).toMatchObject({
    role: 'setup', outsidePlan: true, status: 'passed', attempts: [{ number: 1, status: 'passed' }],
  });
});


test('distinct raw keys for an ambiguous native pair cannot carry positive evidence into outside-plan observations', async () => {
  const operationId = 'c0d0d24e-3246-4d35-9b1d-bfc2219f87d2';
  const launchRef = 'ffa46f6a-0294-4e31-a076-c2909de32207';
  const expectedSha256 = 'f'.repeat(64);
  const startedAt = '2026-11-24T08:00:00.000Z';
  const file = 'smoke/SM-0001-chats-section.spec.ts';
  const setupFile = 'setup/SM-0000-login.setup.ts';
  const phase = 'products-0001';
  const plan = { setupId: 'SM-0000' as const, setupFile, expectedProductIds: ['SM-0001'], browsers: ['webkit'],
    setupProjects: ['setup-webkit'], expected: [{ id: 'SM-0001', file, project: 'webkit' }] };
  const environment: BrowserRuntime = { runtime: 'native', os: 'darwin', arch: 'arm64', osVersion: '26.2',
    playwrightVersion: '1.64.1', daemonArch: null, emulation: null, codeRevision: revision };
  const report = parsePlaywrightReport(JSON.stringify({ errors: [], suites: [{ specs: ['a', 'c'].map(char => ({
    id: char.repeat(20) + '-' + 'b'.repeat(20), file, title: 'SM-0001 Fixture',
    tests: [{ projectName: 'webkit', annotations: [], expectedStatus: 'passed', results: [
      { workerIndex: 0, retry: 0, status: 'passed', duration: 1, startTime: startedAt, annotations: [], attachments: [], errors: [] },
    ] }],
  })) }] }));
  const phaseTests = new WeakMap<JSONReportTest, PhaseTestAssociation>();
  for (const spec of allSpecs(report.suites)) {
    const { codeRevision, ...runtime } = environment;
    const evidence: PhaseAttemptFact = {
      key: { operationId, phase, project: 'webkit', testId: spec.id, workerIndex: 0, retry: 0 },
      caseId: 'SM-0001', file, requestedBrowser: 'webkit', observedAt: null, processes: [], processReason: 'observation-missing',
      runtime, source: { status: 'verified', basis: 'immutable-native-image', expectedSha256, imageSourceSha256: expectedSha256, launchRef },
      revision: { candidate: codeRevision, confirmed: codeRevision },
    };
    const [test] = spec.tests;
    phaseTests.set(test, { phase, selected: true, attempts: new Map([[test.results[0], { evidence }]]) });
  }
  const { result } = await buildRunResult({
    plan, runDir: '/unused', operationId, startedAt: new Date(startedAt), stand: null, report, finished: true,
    playwrightExitCode: 0, signal: null, diagnostics: [], failures: [], phaseTests, environment, codeRevision: revision,
    nativeExecution: {
      version: 1, sealed: true, operationId, launchRef, platform: 'darwin', arch: 'arm64', bunVersion: '1.4.4',
      playwrightVersion: '1.64.1', commit: revision, tree: 'b'.repeat(40),
      imageSha256: expectedSha256, projectManifestSha256: expectedSha256, depsManifestSha256: expectedSha256,
      bunSha256: expectedSha256, lockSha256: expectedSha256,
      inputs: [
        { id: 'SM-0000', file: 'tests/web-pc/' + setupFile, project: 'setup-webkit', sourceSha256: expectedSha256 },
        { id: 'SM-0001', file: 'tests/web-pc/' + file, project: 'webkit', sourceSha256: expectedSha256 },
      ],
    },
  });
  const raw = Buffer.from(JSON.stringify(result));
  expect(readSavedResult(raw).rawBytes).toBe(raw);
  expect(result.tests['SM-0001'].webkit).toMatchObject({ status: 'missing', attempts: [] });
  expect(result.unmatchedTests).toHaveLength(2);
  for (const { test } of result.unmatchedTests) expect(test).toMatchObject({
    outsidePlan: true, status: 'passed', attempts: [{ evidence: {
      source: { status: 'unknown' }, revision: { candidate: revision, confirmed: null },
    } }],
  });
});
