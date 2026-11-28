import { expect, test } from 'bun:test';
import { historyTail } from '../../tests/web-pc/fixtures/chat-dialogs/empty-draft';

const baseline = ['first', 'second', 'last'];

test('older rows prepended by the virtual history preserve the known tail', () => {
  expect(historyTail(['older-1', 'older-2', ...baseline], baseline.length)).toEqual(baseline);
});

test.each([
  ['a newly appended message', ['older', ...baseline, 'new']],
  ['removal from the known tail', ['older', 'first', 'last']],
  ['reordering in the known tail', ['older', 'second', 'first', 'last']],
  ['the entire baseline repeated at the end', [...baseline, ...baseline]],
  ['a known message ID in the older prefix', ['second', ...baseline]],
  ['an empty ID in the older prefix', ['', ...baseline]],
  ['a whitespace-only ID in the older prefix', [' ', ...baseline]],
  ['duplicate IDs among older rows', ['older', 'older', ...baseline]],
] as const)('history comparison detects %s', (_description, ids) => {
  expect(historyTail(ids, baseline.length)).not.toEqual(baseline);
});

test('an empty baseline still requires empty history', () => {
  expect(historyTail([], 0)).toEqual([]);
  expect(historyTail(['new'], 0)).not.toEqual([]);
});
