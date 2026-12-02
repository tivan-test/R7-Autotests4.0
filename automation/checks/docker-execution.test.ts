import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as image from '../runner/docker-image-manifest';
import * as runtime from '../runner/docker-execution';

const roots = ['automation', 'docker', 'tests', 'bun.lock', 'package.json', 'playwright.config.ts', 'tsconfig.json', 'eslint.config.mjs'];
test('image seal binds every copied project root to the Git commit, including nested additions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r7-image-'));
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args]);
  try {
    for (const root of roots) {
      if (root.includes('.')) writeFileSync(join(dir, root), root);
      else {
        mkdirSync(join(dir, root));
        writeFileSync(join(dir, root, 'input.ts'), root);
      }
    }
    git('init', '-q'); git('add', '.');
    git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture');
    const commit = git('rev-parse', 'HEAD').toString().trim();
    const commitBytes = git('cat-file', 'commit', 'HEAD').toString('base64');
    const tree = git('cat-file', 'tree', 'HEAD^{tree}').toString('base64');
    expect(image.verifyGitInputs(dir, commit, commitBytes, tree)).toBe(git('rev-parse', 'HEAD^{tree}').toString().trim());
    expect(() => image.verifyGitInputs(dir, '0'.repeat(40), commitBytes, tree)).toThrow();
    writeFileSync(join(dir, 'tests', 'extra.ts'), 'extra');
    expect(() => image.verifyGitInputs(dir, commit, commitBytes, tree)).toThrow();
    rmSync(join(dir, 'tests', 'extra.ts'));
    writeFileSync(join(dir, 'bun.lock'), 'new dependencies');
    expect(() => image.verifyGitInputs(dir, commit, commitBytes, tree)).toThrow();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

function mount(where: string, access = 'rw', kind = 'ext4', subtree = '/') {
  return `17 1 0:27 ${subtree} ${where} ${access},relatime - ${kind} root rw`;
}
const normal = [mount('/', 'ro', 'overlay'), mount('/tmp', 'rw', 'tmpfs'), mount('/proc', 'rw', 'proc'),
  mount('/dev', 'rw', 'tmpfs'), mount('/dev/shm', 'rw', 'tmpfs'), mount('/etc/hosts'),
  mount('/app/private/auth'), mount('/app/private/runs'), mount('/run/r7-expiry'),
  mount('/usr/sbin/docker-init', 'ro', 'overlay', '/usr/libexec/docker/docker-init')];

test('mount proof denies even read-only overlays of code, browsers, configuration and the seal', () => {
  expect(runtime.immutableDockerMounts(normal.join('\n'))).toBe(true);
  for (const replacement of [
    mount('/usr/sbin/docker-init', 'rw', 'overlay', '/usr/libexec/docker/docker-init'),
    mount('/usr/sbin/docker-init', 'ro', 'overlay', '/some/other/docker-init'),
    mount('/usr/sbin/another-init', 'ro', 'overlay', '/usr/libexec/docker/docker-init'),
  ]) {
    expect(runtime.immutableDockerMounts([...normal.slice(0, -1), replacement].join('\n'))).toBe(false);
  }
  for (const target of ['/app', '/app/tests/spec.ts', '/app/node_modules/pkg', '/ms-playwright', '/usr/local/bin/bun',
    '/etc/r7-runner-image.json', '/etc', '/root', '/tmp/cache', '/app/private', '/opt', '/var/tmp']) {
    expect(runtime.immutableDockerMounts([...normal, mount(target, 'ro')].join('\n'))).toBe(false);
  }
  expect(runtime.immutableDockerMounts(normal.map(line => line.replace('/ / ro,', '/ / rw,')).join('\n'))).toBe(false);
  expect(runtime.immutableDockerMounts(normal.map(line => line.replace('/tmp rw,relatime - tmpfs', '/tmp rw,relatime - ext4')).join('\n'))).toBe(false);
});

import type { JSONReport } from '@playwright/test/reporter';
import { collectPhaseAttemptFacts, phaseEvidenceAnnotation } from '../runner/phase-attempt-evidence';
import { type BrowserRuntime } from '../runner/browser-evidence';

test('only an unambiguous in-image worker with matching phase, digest and commit confirms the Docker source', () => {
  const phase = { phase: 'products-0001', operationId: '01234567-0123-4567-89ab-0123456789ab' };
  const expected = 'a'.repeat(64), commit = 'b'.repeat(40), manifestSha256 = 'c'.repeat(64);
  const pair = { id: 'SM-0001', project: 'chromium', file: 'smoke/SM-0001-result.spec.ts' };
  const machine: BrowserRuntime = { runtime: 'docker', codeRevision: commit, os: 'linux', osVersion: 'Ubuntu', arch: 'arm64',
    daemonArch: 'arm64', emulation: false, playwrightVersion: '1.64.1' };
  const key = { ...phase, project: pair.project, testId: 'a'.repeat(20) + '-' + 'b'.repeat(20), workerIndex: 0, retry: 0 };
  function collect({ digest = expected, revision = commit, sealed = true, copies = 1, sameTest = false } = {}) {
    const description = JSON.stringify({ key, file: pair.file, caseId: pair.id, observedAt: '2026-11-30T00:00:01.000Z',
      runtime: { os: 'linux', arch: 'arm64', playwrightVersion: '1.64.1' }, dockerSourceSha256: digest,
      processes: [{ status: 'unknown', ordinal: 1, role: 'worker', reason: 'process-unconfirmed' }] });
    function spec(index: number) {
      return { id: sameTest || !index ? key.testId : 'c'.repeat(20) + '-' + 'd'.repeat(20),
        title: pair.id + ' Result', file: pair.file, tests: [{ projectName: pair.project, annotations: [], results: [{
          workerIndex: 0, retry: 0, annotations: [{ type: phaseEvidenceAnnotation, description }] }] }] };
    }
    const report = { suites: [{ specs: Array.from({ length: copies }, (_, index) => spec(index)) }] } as unknown as JSONReport;
    return collectPhaseAttemptFacts(phase, report, [pair], machine, { scope: { ...phase, ...pair, expectedSha256: expected },
      beforeSha256: expected, afterSha256: expected }, { before: commit, after: revision }, undefined,
    sealed ? { commit, manifestSha256 } : undefined);
  }
  expect(collect()[0]).toMatchObject({ source: { status: 'verified', basis: 'immutable-docker-image', imageSourceSha256: expected,
    expectedSha256: expected, manifestSha256 }, revision: { confirmed: commit } });
  for (const options of [{ sealed: false }, { digest: 'c'.repeat(64) }, { revision: 'd'.repeat(40) }, { copies: 2 }, { copies: 2, sameTest: true }]) {
    expect(collect(options).every(fact => fact.source.status === 'unknown' && fact.revision.confirmed === null)).toBe(true);
  }
});

test('the Docker coordinator can prepare accounts while Bun dotenv autoload stays disabled', () => {
  const script = readFileSync(join(import.meta.dir, '../../docker/runner/entrypoint.sh'), 'utf8');
  expect(script).toContain('--no-env-file');
  expect(script).not.toContain('R7_NO_DOTENV');
});

test('each Docker Playwright CLI has fresh transform caches and a controlled child environment', () => {
  const temp = mkdtempSync(join(tmpdir(), 'r7-cli-test-'));
  try {
    const input = { NODE_OPTIONS: '--require extraneous.js', PWTEST_CACHE_DIR: '/host-cache', R7_USER1_LOGIN: 'fixture' };
    const first = runtime.dockerCliEnvironment(temp, input), second = runtime.dockerCliEnvironment(temp, input);
    expect(first.env.PWTEST_CACHE_DIR).not.toBe(second.env.PWTEST_CACHE_DIR);
    expect(first.env).not.toHaveProperty('NODE_OPTIONS');
    expect(first.env).toMatchObject({ R7_NO_DOTENV: '1', R7_USER1_LOGIN: 'fixture', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0',
      PLAYWRIGHT_BROWSERS_PATH: '/ms-playwright' });
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
