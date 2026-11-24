import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import FailureReporter, { firstFailures } from '../runner/failure-reporter';

const item = { title: 'SM-0099 Fixture', parent: { project: () => ({ name: 'chromium' }) } } as unknown as TestCase;
const step = (title: string, message: string) => ({ title, category: 'test.step', error: { message } }) as TestStep;
test('reporter preserves the first failed step and cannot replace it with a cleanup failure', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r7-first-failure-'));
  try {
    const outputFile = join(dir, 'first.jsonl');
    const reporter = new FailureReporter({ outputFile });
    const result = { retry: 0 } as TestResult;
    reporter.onStepEnd(item, result, step('1. Открыть окно.', 'original assertion failed'));
    reporter.onStepEnd(item, result, step('finally', 'cleanup failed'));
    const records = readFileSync(outputFile, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ step: '1. Открыть окно.', message: 'original assertion failed', retry: 0 });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('artifact write errors are contained, leaving the original test error untouched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r7-failure-write-'));
  try {
    const path = join(dir, 'not-a-directory');
    writeFileSync(path, 'fixture');
    const reporter = new FailureReporter({ outputFile: join(path, 'first.jsonl') });
    const failed = step('1. Открыть окно.', 'original assertion failed');
    expect(() => reporter.onStepEnd(item, { retry: 0 } as TestResult, failed)).not.toThrow();
    expect(failed.error?.message).toBe('original assertion failed');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('reporter retains the serialized value of a non-Error failure', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r7-first-value-'));
  try {
    const outputFile = join(dir, 'first.jsonl');
    const reporter = new FailureReporter({ outputFile });
    const failed = { title: '1. Fixture', category: 'test.step', error: { value: 'false' } } as TestStep;
    reporter.onStepEnd(item, { retry: 0 } as TestResult, failed);
    expect(firstFailures(outputFile)[0]?.message).toBe('false');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a partial or malformed diagnostic record cannot erase an already saved first error', () => {
  const dir = mkdtempSync(join(tmpdir(),'r7-first-partial-'));
  try {
    const file = join(dir,'first.jsonl');
    const record = {title:'SM-0099 Fixture',project:'chromium',retry:0,step:'1. Открыть окно.',message:'original assertion failed'};
    writeFileSync(file, JSON.stringify(record)+'\nnull\n{}\n{"partial":');
    expect(firstFailures(file)).toEqual([record]);
    expect(firstFailures(join(dir,'missing.jsonl'))).toEqual([]);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('actual Playwright records the failing authored step before a finally error, without a browser', () => {
  const root = join(import.meta.dir,'../..');
  const dir = mkdtempSync(join(tmpdir(),'r7-reporter-pw-'));
  try {
    symlinkSync(join(root,'node_modules'),join(dir,'node_modules'),'dir');
    const outputFile = join(dir,'first.jsonl');
    writeFileSync(join(dir,'fixture.spec.ts'), `import {test} from '@playwright/test';
      test('SM-0099 Fixture',async()=>{try {await test.step('1. Открыть окно.',async()=>{throw Error('original assertion failed');});}
        finally {throw Error('cleanup failed');}});`);
    writeFileSync(join(dir,'playwright.config.ts'), `export default {testDir:${JSON.stringify(dir)},retries:0,workers:1,
      outputDir:${JSON.stringify(join(dir,'artifacts'))},reporter:[[${JSON.stringify(join(root,'automation/runner/failure-reporter.ts'))},{outputFile:${JSON.stringify(outputFile)}}]]};`);
    const result = Bun.spawnSync([process.execPath, '--no-env-file', join(root, 'node_modules/@playwright/test/cli.js'), 'test', '--config', join(dir, 'playwright.config.ts')],
      {cwd:root,env:{PATH:process.env.PATH,R7_NO_DOTENV:'1'},timeout:20_000});
    expect(result.exitCode,result.stderr.toString()).toBe(1);
    const records = readFileSync(outputFile,'utf8').trim().split('\n').map(line=>JSON.parse(line));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({step:'1. Открыть окно.',message:'Error: original assertion failed',project:'',retry:0});
  } finally {rmSync(dir,{recursive:true,force:true});}
});
