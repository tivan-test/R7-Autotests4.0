import { expect, test } from 'bun:test';
import type { Page, TestInfo } from '@playwright/test';
import { withTestCleanup } from '../runner/test-cleanup';

function fixture() {
  const events: string[] = [];
  const page: Pick<Page, 'screenshot'> = {
    screenshot: async () => {
      events.push('screenshot');
      return Buffer.alloc(0);
    },
  };
  const testInfo: Pick<TestInfo, 'outputPath' | 'attach'> = {
    outputPath: file => file,
    attach: async (_name, options) => {
      events.push(options?.path ? 'attach PNG' : String(options?.body));
    },
  };
  return { page, testInfo, events };
}

const thrownValues: [string, unknown][] = [
  ['Error', new Error('primary')],
  ['undefined', undefined],
  ['null', null],
  ['false', false],
  ['zero', 0],
  ['empty string', ''],
];

test.each(thrownValues)(
  'captures the page before explicit cleanup and preserves the original throw (%s)',
  async (_label, primary) => {
    const { page, testInfo, events } = fixture();
    const returned = Symbol('returned');
    const thrown = await withTestCleanup({
      page, testInfo,
      cleanup: () => {
        events.push('cleanup');
        throw new Error('cleanup error');
      },
    }, () => {
      throw primary;
    }).then(() => returned, error => error);

    expect(thrown).toBe(primary);
    expect(events.slice(0, 3)).toEqual(['screenshot', 'attach PNG', 'cleanup']);
    expect(events[3]).toContain('cleanup error');
  },
);

test('fails for cleanup alone and keeps its diagnosis distinct', async () => {
  const { page, testInfo, events } = fixture();
  const cleanupError = new Error('cleanup only');
  const thrown = await withTestCleanup({
    page, testInfo,
    cleanup: () => { throw cleanupError; },
  }, async () => 'body passed').then(() => null, error => error);

  expect(thrown).toBe(cleanupError);
  expect(events).toHaveLength(1);
  expect(events[0]).toContain('cleanup only');
});

test.each(['screenshot', 'attachment'])(
  'runs cleanup and preserves the primary error after a diagnostic %s failure',
  async failure => {
    const { page, testInfo, events } = fixture();
    const primary = new Error('primary failed');
    if (failure === 'screenshot') page.screenshot = async () => { throw new Error('screenshot failed'); };
    testInfo.attach = async () => { throw new Error('attachment failed'); };
    const thrown = await withTestCleanup({
      page, testInfo,
      cleanup: async () => {
        events.push('cleanup');
        throw new Error('cleanup failed too');
      },
    }, async () => { throw primary; }).then(() => null, error => error);

    expect(thrown).toBe(primary);
    expect(events).toEqual(failure === 'screenshot' ? ['cleanup'] : ['screenshot', 'cleanup']);
  },
);

test('returns the body result after cleanup when both succeed', async () => {
  const { page, testInfo, events } = fixture();
  const result = await withTestCleanup({
    page, testInfo,
    cleanup: () => { events.push('cleanup'); },
  }, async () => 42);

  expect(result).toBe(42);
  expect(events).toEqual(['cleanup']);
});
