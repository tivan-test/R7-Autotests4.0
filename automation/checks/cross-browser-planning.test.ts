import { expect, test } from 'bun:test';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import config from '../../playwright.config';
import { makeRunPlan } from '../runner/run';

const root = join(import.meta.dir, '../..');
const profiles = ['chrome', 'edge', 'firefox', 'webkit', 'yandex', 'chromium'];
const rg = {
  id: 'RG-0001', title: 'RG-0001 Example', tags: ['@regress', '@accounts-3'],
  file: 'regress/RG-0001-fixture.spec.ts', projects: profiles,
};

test('regress uses requested browsers only', () => {
  expect(makeRunPlan([rg], { browsers: ['webkit', 'firefox'], only: 'regress' })).toMatchObject({
    expected: [
      { id: 'RG-0001', project: 'webkit', file: rg.file },
      { id: 'RG-0001', project: 'firefox', file: rg.file },
    ],
    browsers: ['webkit', 'firefox'],
    setupProjects: ['setup-webkit', 'setup-firefox'],
    additionalAccounts: [2, 3],
    accountCounts: { 'RG-0001': 3 },
  });
});

test('setup is per selected browser', () => {
  expect(makeRunPlan([rg], { browsers: ['webkit'], ids: ['SM-0000'] })).toMatchObject({
    expected: [], setupProjects: ['setup-webkit'], browsers: ['webkit'],
    expectedProductIds: [], accountCounts: { 'SM-0000': 1 }, additionalAccounts: [],
  });
});

test('each Playwright profile uses its own setup, launch identity and primary state', () => {
  expect(config.projects?.map(project => project.name).sort()).toEqual(
    [...profiles, ...profiles.map(browser => 'setup-' + browser)].sort(),
  );
  for (const [browser, engine, channel] of [
    ['chrome', 'chromium', 'chrome'], ['edge', 'chromium', 'msedge'],
    ['firefox', 'firefox', undefined], ['webkit', 'webkit', undefined],
    ['yandex', 'chromium', undefined], ['chromium', 'chromium', undefined],
  ] as const) {
    const product = config.projects?.find(project => project.name === browser);
    const setup = config.projects?.find(project => project.name === 'setup-' + browser);
    expect(product?.dependencies).toEqual(['setup-' + browser]);
    expect(product?.use?.browserName).toBe(engine);
    expect(product?.use?.channel).toBe(channel);
    expect(setup?.use?.browserName).toBe(engine);
    expect(setup?.use?.channel).toBe(channel);
    expect(product?.use?.storageState).toBe(join(import.meta.dir, '../../private/auth', browser, '1.json'));
    expect(setup?.use?.storageState).toBeUndefined();
    if (browser === 'yandex') {
      expect(product?.use?.launchOptions?.executablePath).toBeTruthy();
      expect(setup?.use?.launchOptions?.executablePath).toBe(product?.use?.launchOptions?.executablePath);
    }
  }
});

function runNative(args: string[], cwd: string) {
  const result = Bun.spawnSync([process.execPath, '--no-env-file', ...args], {
    cwd,
    env: {
      PATH: process.env.PATH, R7_NO_DOTENV: '1',
      PLAYWRIGHT_BROWSERS_PATH: '/__r7_browser_binaries_unavailable__',
    },
    timeout: 15_000,
  });
  return { code: result.exitCode, output: result.stdout.toString() + result.stderr.toString() };
}

function runCli(args: string[], cwd = root) {
  return runNative(['automation/runner/run.ts', ...args], cwd);
}

function runPlaywright(args: string[], cwd = root) {
  return runNative(['node_modules/@playwright/test/cli.js', 'test', ...args], cwd);
}

function copyCliFixture(fixture: string): void {
  mkdirSync(join(fixture, 'automation'));
  for (const path of ['automation/runner', 'automation/catalog', 'automation/settings.env', 'playwright.config.ts', 'package.json']) {
    cpSync(join(root, path), join(fixture, path), { recursive: true });
  }
  symlinkSync(join(root, 'node_modules'), join(fixture, 'node_modules'), 'dir');
}

function listedPairs(output: string) {
  return [...output.matchAll(/^\s+\[([^\]]+)\]\s+›\s+[^/]+\/((?:SM|RG)-\d{4})-/gm)]
    .map(([, project, id]) => [project, id]);
}

test('invalid filters fail before preparation', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'r7-cli-'));
  try {
    copyCliFixture(fixture);
    cpSync(join(root, 'tests', 'web-pc'), join(fixture, 'tests', 'web-pc'), { recursive: true });
    for (const [args, error] of [
      [['--only', 'all', '--only=smoke'], /--only.*один раз/],
      [['--only', 'invalid'], /--only.*smoke.*regress.*all/],
      [['--ids', 'SM-0001,'], /--ids.*ID/],
      [['--browsers', 'chrome,'], /--browsers.*пуст/],
      [['--ids', 'RG-9999'], /Неизвестные ID.*RG-9999/],
      [['--grep', '['], /(?:regular expression|регулярн)/i],
      [['--ids', 'SM-0001', '--grep', 'SM-0001'], /--ids.*отдельно/],
      [['--ids', 'SM-0001', '--only', 'all'], /--ids.*отдельно/],
      [['--only', 'regress', '--grep', '^SM-0001 '], /нет тестов/],
    ] as const) {
      const { code, output } = runCli(['--local', ...args], fixture);
      expect(code, output).toBe(1);
      expect(output).toMatch(error);
      expect(output).not.toMatch(/Подготовка:|Материалы прогона|Не задан R7_USER/);
    }
    expect(existsSync(join(fixture, 'private/runs/run'))).toBe(false);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}, 30_000);

test('native list supports --only all and keeps the deduplicated browser alias order without credentials or installed binaries', () => {
  const { code, output } = runCli(['--list', '--only', 'all', '--browsers', 'msedge,firefox,edge', '--grep', '^(SM-0001|RG-0050) ']);
  expect(code, output).toBe(0);
  expect(output).toContain('Проекты: edge, firefox.');
  for (const project of ['edge', 'firefox']) {
    expect(output).toMatch(new RegExp(`\\[${project}\\].*SM-0001-`));
    expect(output).toMatch(new RegExp(`\\[${project}\\].*RG-0050-`));
    expect(output).toMatch(new RegExp(`\\[setup-${project}\\].*SM-0000-`));
  }
  expect(output).toContain('Total: 6 tests in 3 files');
  expect(output).not.toMatch(/msedge|\[chromium\]|\[setup-chromium\]/);
}, 20_000);

test('setup-only list discovers exactly the selected setup projects', () => {
  const { code, output } = runCli(['--list', '--ids', 'SM-0000', '--browsers', 'webkit,yandex']);
  expect(code, output).toBe(0);
  expect(output).toMatch(/\[setup-webkit\].*SM-0000-/);
  expect(output).toMatch(/\[setup-yandex\].*SM-0000-/);
  expect(output).toContain('Total: 2 tests in 1 file');
  expect(output).not.toMatch(/\[setup-(?:chrome|edge|firefox|chromium)\]/);
}, 20_000);

test('native list prints the full plan in setup, case and requested browser order', () => {
  const { code, output } = runCli(['--list', '--ids', 'SM-0001,RG-0050', '--browsers', 'webkit,edge']);
  expect(code, output).toBe(0);
  expect(listedPairs(output)).toEqual([
    ['setup-webkit', 'SM-0000'],
    ['setup-edge', 'SM-0000'],
    ['webkit', 'SM-0001'],
    ['edge', 'SM-0001'],
    ['webkit', 'RG-0050'],
    ['edge', 'RG-0050'],
  ]);
}, 20_000);

test('direct Playwright discovery defaults to Chrome and accepts an explicit diagnostic project', () => {
  for (const [flags, project] of [
    [[], 'chrome'], [['--project=chromium'], 'chromium'],
  ] as const) {
    const { code, output } = runPlaywright(['--list', 'SM-0001-chats-section.spec.ts', ...flags]);
    expect(code, output).toBe(0);
    expect(listedPairs(output)).toEqual([
      ['setup-' + project, 'SM-0000'], [project, 'SM-0001'],
    ]);
  }
}, 20_000);

test('direct Playwright workers reload the default and explicit projects without using browser fixtures', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'r7-worker-'));
  try {
    copyCliFixture(fixture);
    for (const [folder, file, id] of [
      ['setup', 'SM-0000-worker.setup.ts', 'SM-0000'],
      ['smoke', 'SM-0001-worker.spec.ts', 'SM-0001'],
    ]) {
      const directory = join(fixture, 'tests', 'web-pc', folder);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, file), `
        import { test } from '@playwright/test';
        import { appendFileSync } from 'node:fs';
        test('${id} Worker fixture', { tag: ['@smoke'] }, ({}, info) => {
          appendFileSync('worker-projects.txt', info.project.name + '\\n');
        });
      `);
    }
    const log = join(fixture, 'worker-projects.txt');
    for (const [flags, project] of [
      [[], 'chrome'], [['--project=chromium'], 'chromium'],
    ] as const) {
      const { code, output } = runPlaywright(['SM-0001-worker.spec.ts', ...flags], fixture);
      expect(code, output).toBe(0);
      expect(readFileSync(log, 'utf8').trimEnd().split('\n')).toEqual(['setup-' + project, project]);
      rmSync(log);
    }
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}, 25_000);
